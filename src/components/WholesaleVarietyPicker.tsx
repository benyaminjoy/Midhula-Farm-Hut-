import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Minus, Plus, Search, X } from 'lucide-react';
import { siteConfig } from '../config/siteConfig';
import { getDisplayProductName, useStore } from '../context/StoreContext';
import type { LanguageCode, ProductItem } from '../types';
import { getCategoryColor } from './BrandOrnaments';

export interface SelectedVarietyEntry {
  productId: string;
  quantity: number;
}

interface WholesaleVarietyPickerProps {
  inStockProducts: ProductItem[];
  hasLiveCloudCatalog?: boolean;
  loading: boolean;
  selected: SelectedVarietyEntry[];
  onChangeSelected: (next: SelectedVarietyEntry[]) => void;
  otherEnabled: boolean;
  onToggleOther: (enabled: boolean) => void;
  otherText: string;
  onChangeOtherText: (val: string) => void;
  fallbackText: string;
  onChangeFallbackText: (val: string) => void;
}

const MAX_SELECTIONS = 12;

const CategorySelectAllCheckbox: React.FC<{
  id: string; categoryLabel: string; checked: boolean; indeterminate: boolean;
  disabled: boolean; selectedCount: number; totalCount: number; labelText: string; onToggle: () => void;
}> = ({ id, categoryLabel, checked, indeterminate, disabled, selectedCount, totalCount, labelText, onToggle }) => {
  const ref = useRef<HTMLInputElement | null>(null);
  useEffect(() => { if (ref.current) ref.current.indeterminate = indeterminate; }, [indeterminate]);
  return (
    <label htmlFor={id} className={`inline-flex items-center gap-2 min-h-[44px] px-2.5 py-1 rounded-md text-[11px] font-semibold select-none transition-colors ${disabled ? 'text-[#77777F] cursor-not-allowed opacity-55' : 'text-[#D7D7DC] hover:text-[#FF5EBB] hover:bg-[#29292C]/60 cursor-pointer'} focus-within:ring-2 focus-within:ring-[#FF5EBB]`}>
      <input ref={ref} id={id} type="checkbox" checked={checked} disabled={disabled} onChange={onToggle} aria-label={`${labelText} — ${categoryLabel} (${selectedCount}/${totalCount})`} className="sr-only" />
      <span aria-hidden="true" className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${checked || indeterminate ? 'bg-[#D61F93] border-[#D61F93] text-white' : 'border-[#3A3A3F] bg-[#0C0C0D]'}`}>
        {checked ? <Check className="w-3 h-3" /> : indeterminate ? <Minus className="w-3 h-3" /> : null}
      </span>
      <span>{labelText}</span>
      <span className="font-accent text-[10px] tabular-nums text-[#A6A6AE]">({selectedCount}/{totalCount})</span>
    </label>
  );
};

const SelectedChips: React.FC<{
  selected: SelectedVarietyEntry[]; productById: Map<string, ProductItem>; lang: LanguageCode;
  onDeltaQty: (id: string, delta: number) => void; onRemove: (id: string) => void;
}> = ({ selected, productById, lang, onDeltaQty, onRemove }) => (
  <div className="flex flex-wrap gap-2 pt-0.5">
    {selected.map((entry) => {
      const product = productById.get(entry.productId);
      if (!product) return null;
      const name = getDisplayProductName(product, lang);
      return (
        <div key={entry.productId} className="inline-flex items-center gap-1.5 pl-2.5 pr-1 py-1 rounded-lg border border-[#3A3A3F] bg-[#151516] text-xs text-[#F4F4F6]">
          <span className={`w-2 h-2 rounded-full ${getCategoryColor(product.category).dot} shrink-0`} aria-hidden="true" />
          <span className="font-medium max-w-[160px] truncate">{name}</span>
          <div className="inline-flex items-center rounded border border-[#3A3A3F] bg-[#29292C] ml-1">
            <button type="button" onClick={() => onDeltaQty(entry.productId, -1)} aria-label={`Decrease quantity for ${name}`} className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-[#D7D7DC] hover:text-white cursor-pointer"><Minus className="w-3.5 h-3.5" /></button>
            <span className="min-w-[24px] text-center font-accent text-[11px] font-semibold tabular-nums text-[#F4F4F6]">{entry.quantity}</span>
            <button type="button" onClick={() => onDeltaQty(entry.productId, 1)} aria-label={`Increase quantity for ${name}`} className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-[#D7D7DC] hover:text-white cursor-pointer"><Plus className="w-3.5 h-3.5" /></button>
          </div>
          <button type="button" onClick={() => onRemove(entry.productId)} aria-label={`Remove ${name}`} className="min-w-[44px] min-h-[44px] rounded inline-flex items-center justify-center text-[#A6A6AE] hover:text-[#FF5EBB] cursor-pointer"><X className="w-4 h-4" /></button>
        </div>
      );
    })}
  </div>
);

const PickerOptionsList: React.FC<{
  listboxId: string; labelId: string; lang: LanguageCode; hasLiveCloudCatalog: boolean;
  grouped: { category: string; label: string; items: ProductItem[] }[];
  selectedIds: Set<string>; flatOptionIds: string[]; activeIndex: number; atLimit: boolean;
  otherEnabled: boolean; onSetActive: (i: number) => void;
  onToggleProduct: (id: string) => void; onToggleCategory: (items: ProductItem[]) => void; onToggleOther: () => void;
}> = ({ listboxId, labelId, lang, hasLiveCloudCatalog, grouped, selectedIds, flatOptionIds, activeIndex, atLimit, otherEnabled, onSetActive, onToggleProduct, onToggleCategory, onToggleOther }) => (
  <div id={listboxId} role="listbox" aria-multiselectable="true" aria-labelledby={labelId} className="flex-1 overflow-y-auto divide-y divide-[#2A2A2E]">
    {grouped.length === 0 && (
      <p className="px-4 py-5 text-xs text-[#A6A6AE] text-center">{lang === 'ml' ? 'തിരയലുമായി പൊരുത്തപ്പെടുന്ന സ്റ്റോക്ക് ഇനങ്ങളില്ല — താഴെ "മറ്റുള്ളവ" തിരഞ്ഞെടുക്കാം' : 'No matching in-stock varieties — select "Other / not listed" below'}</p>
    )}
    {grouped.map((g) => {
      const dot = getCategoryColor(g.category).dot;
      const selCount = g.items.filter((p) => selectedIds.has(p.id)).length;
      const allSel = g.items.length > 0 && selCount === g.items.length;
      return (
        <div key={g.category} className="py-1.5">
          <div className="px-3.5 py-1 flex items-center justify-between gap-2 bg-[#151516]/80">
            <span className="inline-flex items-center gap-2 font-accent text-[11px] font-semibold uppercase tracking-[0.12em] text-[#A6A6AE] min-w-0">
              <span className={`w-2 h-2 rounded-full shrink-0 ${dot}`} aria-hidden="true" />
              <span className="truncate">{g.label}</span>
            </span>
            <CategorySelectAllCheckbox id={`${listboxId}-all-${g.category}`} categoryLabel={g.label} checked={allSel} indeterminate={selCount > 0 && !allSel} disabled={!allSel && atLimit} selectedCount={selCount} totalCount={g.items.length} labelText={lang === 'ml' ? 'എല്ലാം തിരഞ്ഞെടുക്കുക' : 'Select all'} onToggle={() => onToggleCategory(g.items)} />
          </div>
          {g.items.map((p) => {
            const isSel = selectedIds.has(p.id);
            const idx = flatOptionIds.indexOf(p.id);
            const qtyText = hasLiveCloudCatalog && p.showQuantity && typeof p.quantity === 'number' && p.quantity > 0
              ? ` — ${p.quantity} ${lang === 'ml' ? 'എണ്ണം' : 'pcs'}`
              : '';
            return (
              <button key={p.id} type="button" role="option" aria-selected={isSel} disabled={!isSel && atLimit} onMouseEnter={() => onSetActive(idx)} onClick={() => onToggleProduct(p.id)} className={`w-full min-h-[48px] px-3.5 py-2 flex items-center justify-between gap-3 text-left text-sm transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${idx === activeIndex ? 'bg-[#29292C]' : 'hover:bg-[#29292C]/70'}`}>
                <span className="flex items-center gap-2.5 min-w-0">
                  <span className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${isSel ? 'bg-[#D61F93] border-[#D61F93] text-white' : 'border-[#3A3A3F] bg-[#151516]'}`} aria-hidden="true">{isSel && <Check className="w-3 h-3" />}</span>
                  <span className={`w-2 h-2 rounded-full ${dot} shrink-0`} aria-hidden="true" />
                  <span className="text-[#F4F4F6] truncate">{getDisplayProductName(p, lang)}{qtyText && <span className="text-xs text-[#A6A6AE] font-accent tabular-nums">{qtyText}</span>}</span>
                </span>
                {hasLiveCloudCatalog && (
                  <span className="font-accent text-[10px] uppercase tracking-[0.08em] text-[#2FD14F] shrink-0">{lang === 'ml' ? 'സ്റ്റോക്കുണ്ട്' : 'In stock'}</span>
                )}
              </button>
            );
          })}
        </div>
      );
    })}
    <div className="py-1.5">
      <button type="button" role="option" aria-selected={otherEnabled} onMouseEnter={() => onSetActive(flatOptionIds.length - 1)} onClick={onToggleOther} className={`w-full min-h-[48px] px-3.5 py-2 flex items-center gap-2.5 text-left text-sm transition-colors cursor-pointer ${activeIndex === flatOptionIds.length - 1 ? 'bg-[#29292C]' : 'hover:bg-[#29292C]/70'}`}>
        <span className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${otherEnabled ? 'bg-[#D61F93] border-[#D61F93] text-white' : 'border-[#3A3A3F] bg-[#151516]'}`} aria-hidden="true">{otherEnabled && <Check className="w-3 h-3" />}</span>
        <span className="text-[#D7D7DC] font-medium">{lang === 'ml' ? 'മറ്റുള്ളവ / ലിസ്റ്റിൽ ഇല്ലാത്തവ' : 'Other / not listed'}</span>
      </button>
    </div>
  </div>
);

function usePickerOutsideClose(open: boolean, containerRef: React.RefObject<HTMLDivElement | null>, setOpen: (v: boolean) => void) {
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); window.removeEventListener('keydown', onKey); };
  }, [open, containerRef, setOpen]);
}

function getTriggerLabel(selCount: number, otherEnabled: boolean, hasLiveCloudCatalog: boolean, lang: LanguageCode): string {
  if (selCount > 0) return lang === 'ml' ? `${selCount} ഇനങ്ങൾ തിരഞ്ഞെടുത്തു` : `${selCount} ${selCount === 1 ? 'variety' : 'varieties'} selected`;
  if (otherEnabled) return lang === 'ml' ? 'മറ്റുള്ളവ തിരഞ്ഞെടുത്തു' : 'Other / custom variety selected';
  if (hasLiveCloudCatalog) return lang === 'ml' ? 'സ്റ്റോക്കുള്ള ഇനങ്ങൾ തിരഞ്ഞെടുക്കുക...' : 'Select in-stock varieties...';
  return lang === 'ml' ? 'ആവശ്യമുള്ള ഇനങ്ങൾ തിരഞ്ഞെടുക്കുക...' : 'Select varieties to enquire...';
}

function usePickerCatalog(inStockProducts: ProductItem[], selected: SelectedVarietyEntry[], search: string, lang: LanguageCode) {
  const categoryLabels = useMemo(() => new Map<string, string>(siteConfig.categories.map((c) => [c.id, lang === 'ml' ? c.labelMl : c.label])), [lang]);
  const sorted = useMemo(
    () => [...inStockProducts].sort((a, b) => a.category.localeCompare(b.category) || getDisplayProductName(a, lang).localeCompare(getDisplayProductName(b, lang))),
    [inStockProducts, lang]
  );
  const productById = useMemo(() => new Map(sorted.map((p) => [p.id, p])), [sorted]);
  const selectedIds = useMemo(() => new Set(selected.map((s) => s.productId)), [selected]);
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? sorted.filter((p) => `${p.name} ${p.nameMl || ''} ${p.category} ${categoryLabels.get(p.category) || ''}`.toLowerCase().includes(q)) : sorted;
  }, [sorted, search, categoryLabels]);
  const grouped = useMemo(() => {
    const map = new Map<string, ProductItem[]>();
    filtered.forEach((p) => map.set(p.category, [...(map.get(p.category) || []), p]));
    return Array.from(map, ([category, items]) => ({ category, label: categoryLabels.get(category) || category, items }));
  }, [filtered, categoryLabels]);
  const flatOptionIds = useMemo(() => [...filtered.map((p) => p.id), '__other__'], [filtered]);
  return { productById, selectedIds, grouped, flatOptionIds };
}

const PickerPopoverPanel: React.FC<{
  listboxId: string; labelId: string; lang: LanguageCode; hasLiveCloudCatalog: boolean;
  search: string; searchInputRef: React.RefObject<HTMLInputElement | null>;
  grouped: { category: string; label: string; items: ProductItem[] }[];
  selectedIds: Set<string>; flatOptionIds: string[]; activeIndex: number; atLimit: boolean;
  selectedCount: number; otherEnabled: boolean;
  onClose: () => void; onSearch: (v: string) => void; onKeyDown: (e: React.KeyboardEvent) => void;
  onSetActive: (i: number) => void; onToggleProduct: (id: string) => void;
  onToggleCategory: (items: ProductItem[]) => void; onToggleOther: () => void;
}> = (p) => (
  <>
    <div className="fixed inset-0 z-[110] bg-black/75 md:hidden" onClick={p.onClose} aria-hidden="true" />
    <div role="dialog" aria-label={p.lang === 'ml' ? 'സ്റ്റോക്ക് ഇനങ്ങൾ തിരഞ്ഞെടുക്കുക' : 'Select In-Stock Varieties'} className="fixed inset-x-0 bottom-0 z-[120] max-h-[82dvh] rounded-t-2xl border-t border-[#3A3A3F] bg-[#1E1E20] flex flex-col md:absolute md:inset-x-0 md:top-[calc(100%+6px)] md:bottom-auto md:z-40 md:max-h-[340px] md:rounded-xl md:border md:shadow-[0_18px_40px_rgba(0,0,0,0.65)]">
      <div className="md:hidden px-4 pt-3 pb-2 border-b border-[#2A2A2E] flex items-center justify-between">
        <span className="font-accent text-xs uppercase tracking-[0.12em] text-[#F4F4F6]">{p.lang === 'ml' ? 'സ്റ്റോക്ക് ഇനങ്ങൾ തിരഞ്ഞെടുക്കുക' : 'Select In-Stock Varieties'}</span>
        <button type="button" onClick={p.onClose} className="min-h-[44px] min-w-[44px] px-3 rounded-lg bg-[#D61F93] text-white text-xs font-bold cursor-pointer">{p.lang === 'ml' ? 'പൂർത്തിയായി' : 'Done'}</button>
      </div>
      <div className="p-2.5 border-b border-[#2A2A2E] bg-[#151516] md:rounded-t-xl">
        <div className="relative">
          <Search className="w-4 h-4 text-[#A6A6AE] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
          <input ref={p.searchInputRef} type="search" value={p.search} onKeyDown={p.onKeyDown} onChange={(e) => p.onSearch(e.target.value)} placeholder={p.lang === 'ml' ? 'ഇനങ്ങൾ തിരയുക...' : 'Search English or Malayalam name...'} aria-label={p.lang === 'ml' ? 'സ്റ്റോക്ക് ഇനങ്ങൾ തിരയുക' : 'Search in-stock varieties'} className="w-full min-h-[44px] pl-9 pr-3 rounded-lg border border-[#3A3A3F] bg-[#29292C] text-sm text-[#F4F4F6] placeholder:text-[#A6A6AE] focus:border-[#D61F93]" />
        </div>
        {p.atLimit && <p className="mt-1.5 text-[11px] text-[#FFB020]">{p.lang === 'ml' ? `പരമാവധി ${MAX_SELECTIONS} ഇനങ്ങൾ തിരഞ്ഞെടുക്കാം` : `Maximum ${MAX_SELECTIONS} varieties selected — remove one to add another`}</p>}
      </div>
      <PickerOptionsList listboxId={p.listboxId} labelId={p.labelId} lang={p.lang} hasLiveCloudCatalog={p.hasLiveCloudCatalog} grouped={p.grouped} selectedIds={p.selectedIds} flatOptionIds={p.flatOptionIds} activeIndex={p.activeIndex} atLimit={p.atLimit} otherEnabled={p.otherEnabled} onSetActive={p.onSetActive} onToggleProduct={p.onToggleProduct} onToggleCategory={p.onToggleCategory} onToggleOther={p.onToggleOther} />
      <div className="md:hidden px-4 pt-2.5 border-t border-[#2A2A2E] bg-[#151516] flex items-center justify-between" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
        <span className="font-accent text-xs text-[#A6A6AE] tabular-nums">{p.selectedCount} / {MAX_SELECTIONS} {p.lang === 'ml' ? 'തിരഞ്ഞെടുത്തു' : 'selected'}</span>
        <button type="button" onClick={p.onClose} className="min-h-[44px] min-w-[44px] px-5 rounded-lg bg-[#D61F93] text-white text-sm font-bold cursor-pointer">{p.lang === 'ml' ? 'പൂർത്തിയായി' : 'Done'}</button>
      </div>
    </div>
  </>
);

function handlePickerListKey(
  e: React.KeyboardEvent,
  flatOptionIds: string[],
  activeIndex: number,
  setActiveIndex: React.Dispatch<React.SetStateAction<number>>,
  onPick: (id: string) => void,
  onClose: () => void
) {
  const len = Math.max(1, flatOptionIds.length);
  if (e.key === 'ArrowDown') { e.preventDefault(); setActiveIndex((p) => (p + 1) % len); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); setActiveIndex((p) => (p - 1 + len) % len); }
  else if (e.key === 'Enter') { e.preventDefault(); if (flatOptionIds[activeIndex]) onPick(flatOptionIds[activeIndex]); }
  else if (e.key === 'Escape') { e.preventDefault(); onClose(); }
}

function usePickerSelectionHandlers(
  selected: SelectedVarietyEntry[],
  selectedIds: Set<string>,
  productById: Map<string, ProductItem>,
  onChangeSelected: (next: SelectedVarietyEntry[]) => void
) {
  const toggleProduct = (id: string) => {
    if (selectedIds.has(id)) onChangeSelected(selected.filter((s) => s.productId !== id));
    else if (selected.length < MAX_SELECTIONS) onChangeSelected([...selected, { productId: id, quantity: 1 }]);
  };

  const toggleCategory = (items: ProductItem[]) => {
    const ids = new Set(items.map((i) => i.id));
    if (items.length > 0 && items.every((i) => selectedIds.has(i.id))) {
      onChangeSelected(selected.filter((s) => !ids.has(s.productId)));
      return;
    }
    const adds = items
      .filter((i) => !selectedIds.has(i.id))
      .slice(0, MAX_SELECTIONS - selected.length)
      .map((i) => ({ productId: i.id, quantity: 1 }));
    if (adds.length) onChangeSelected([...selected, ...adds]);
  };

  const updateQty = (id: string, delta: number) => {
    const prod = productById.get(id);
    const cap = prod?.showQuantity && typeof prod.quantity === 'number' && prod.quantity > 0 ? Math.min(999, Math.floor(prod.quantity)) : 999;
    onChangeSelected(selected.map((e) => (e.productId === id ? { ...e, quantity: Math.max(1, Math.min(cap, e.quantity + delta)) } : e)));
  };

  const removeProduct = (id: string) => onChangeSelected(selected.filter((s) => s.productId !== id));
  return { toggleProduct, toggleCategory, updateQty, removeProduct };
}

const PickerFallbackField: React.FC<{
  loading: boolean;
  lang: LanguageCode;
  fallbackText: string;
  onChangeFallbackText: (v: string) => void;
}> = ({ loading, lang, fallbackText, onChangeFallbackText }) => (
  <div>
    <label htmlFor={loading ? undefined : 'wholesale-varieties-fallback'} className="block text-xs font-semibold text-[#D7D7DC] mb-1.5">
      {lang === 'ml' ? 'ആവശ്യമുള്ള ഇനങ്ങൾ *' : 'Varieties needed *'}
    </label>
    {loading ? (
      <div aria-busy="true" className="w-full min-h-[44px] rounded-lg border border-[#3A3A3F] bg-[#29292C] animate-pulse" />
    ) : (
      <input id="wholesale-varieties-fallback" type="text" required value={fallbackText} onChange={(e) => onChangeFallbackText(e.target.value.slice(0, 240))} placeholder={lang === 'ml' ? 'ആവശ്യമുള്ള മത്സ്യ ഇനങ്ങൾ എഴുതുക' : 'Type the varieties you need'} className="w-full min-h-[44px] px-3.5 rounded-lg border border-[#3A3A3F] bg-[#29292C] text-sm text-[#F4F4F6] placeholder:text-[#A6A6AE] focus:border-[#D61F93]" />
    )}
  </div>
);

export const WholesaleVarietyPicker: React.FC<WholesaleVarietyPickerProps> = (props) => {
  const { inStockProducts, hasLiveCloudCatalog = false, loading, selected, onChangeSelected, otherEnabled, onToggleOther, otherText, onChangeOtherText, fallbackText, onChangeFallbackText } = props;
  const { lang } = useStore();
  const listboxId = useId();
  const labelId = useId();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  usePickerOutsideClose(open, containerRef, setOpen);
  useEffect(() => {
    if (!open) return;
    setActiveIndex(0);
    const id = window.setTimeout(() => searchInputRef.current?.focus(), 30);
    return () => window.clearTimeout(id);
  }, [open]);

  const { productById, selectedIds, grouped, flatOptionIds } = usePickerCatalog(inStockProducts, selected, search, lang);
  const { toggleProduct, toggleCategory, updateQty, removeProduct } = usePickerSelectionHandlers(selected, selectedIds, productById, onChangeSelected);

  if (inStockProducts.length === 0) {
    return <PickerFallbackField loading={loading} lang={lang} fallbackText={fallbackText} onChangeFallbackText={onChangeFallbackText} />;
  }

  const labelCopy = hasLiveCloudCatalog
    ? (lang === 'ml' ? 'ആവശ്യമുള്ള സ്റ്റോക്ക് ഇനങ്ങൾ *' : 'Varieties needed (in-stock) *')
    : (lang === 'ml' ? 'ആവശ്യമുള്ള ഇനങ്ങൾ *' : 'Varieties to enquire *');

  return (
    <div ref={containerRef} className="relative space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <label id={labelId} className="block text-xs font-semibold text-[#D7D7DC]">{labelCopy}</label>
        <span className="font-accent text-[11px] text-[#A6A6AE] tabular-nums">{selected.length} / {MAX_SELECTIONS}</span>
      </div>
      <button type="button" role="combobox" aria-expanded={open} aria-controls={listboxId} aria-labelledby={labelId} aria-haspopup="listbox" onClick={() => setOpen((p) => !p)} className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-[#3A3A3F] bg-[#29292C] hover:border-[#D61F93] text-left flex items-center justify-between gap-2 text-sm text-[#F4F4F6] transition-colors cursor-pointer">
        <span className={selected.length === 0 && !otherEnabled ? 'text-[#A6A6AE]' : 'text-[#F4F4F6]'}>{getTriggerLabel(selected.length, otherEnabled, hasLiveCloudCatalog, lang)}</span>
        <ChevronDown className={`w-4 h-4 text-[#A6A6AE] shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {selected.length > 0 && <SelectedChips selected={selected} productById={productById} lang={lang} onDeltaQty={updateQty} onRemove={removeProduct} />}
      {otherEnabled && (
        <div>
          <label htmlFor="wholesale-other-variety" className="block text-[11px] font-semibold text-[#A6A6AE] mb-1">{lang === 'ml' ? 'മറ്റു ഇനങ്ങൾ എഴുതുക' : 'Specify other varieties (max 120 chars)'}</label>
          <input id="wholesale-other-variety" type="text" maxLength={120} value={otherText} onChange={(e) => onChangeOtherText(e.target.value.slice(0, 120))} placeholder={lang === 'ml' ? 'ഉദാ: കോയി ഗപ്പി, പ്രത്യേക ചെമ്മീൻ ഇനങ്ങൾ' : 'e.g. Koi Guppy trios, custom shrimp grades'} className="w-full min-h-[44px] px-3.5 rounded-lg border border-[#3A3A3F] bg-[#29292C] text-sm text-[#F4F4F6] placeholder:text-[#A6A6AE] focus:border-[#D61F93]" />
        </div>
      )}
      {open && (
        <PickerPopoverPanel
          listboxId={listboxId} labelId={labelId} lang={lang} hasLiveCloudCatalog={hasLiveCloudCatalog}
          search={search} searchInputRef={searchInputRef} grouped={grouped} selectedIds={selectedIds}
          flatOptionIds={flatOptionIds} activeIndex={activeIndex} atLimit={selected.length >= MAX_SELECTIONS}
          selectedCount={selected.length} otherEnabled={otherEnabled} onClose={() => setOpen(false)}
          onSearch={(v) => { setSearch(v); setActiveIndex(0); }}
          onKeyDown={(e) => handlePickerListKey(e, flatOptionIds, activeIndex, setActiveIndex, (id) => (id === '__other__' ? onToggleOther(!otherEnabled) : toggleProduct(id)), () => setOpen(false))}
          onSetActive={setActiveIndex} onToggleProduct={toggleProduct} onToggleCategory={toggleCategory} onToggleOther={() => onToggleOther(!otherEnabled)}
        />
      )}
    </div>
  );
};
