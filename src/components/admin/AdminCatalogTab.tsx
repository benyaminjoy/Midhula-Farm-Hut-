import React from 'react';
import { CloudUpload, PackagePlus, Plus, Search, X } from 'lucide-react';
import { siteConfig, StockStatus } from '../../config/siteConfig';
import type { ProductItem } from '../../types';
import { DEFAULT_PRODUCTS } from '../../utils/catalogData';
import { AdminProductRow } from './AdminProductRow';
import type { SampleStockStatus, SampleStockSummary } from './sampleStock';

export interface AdminCatalogTabProps {
  filteredProducts: ProductItem[];
  isFiltered: boolean;
  isOwner: boolean;
  catalogInitialized: boolean;
  productsFromCloud: boolean;
  missingDemoCount: number;
  seeding: boolean;
  addingSampleStock: boolean;
  sampleStockResult: SampleStockSummary | null;
  search: string;
  categoryFilter: string;
  stockFilter: string;
  visibilityFilter: 'all' | 'visible' | 'hidden';
  selectedIds: string[];
  allVisibleSelected: boolean;
  confirmDeleteId: string | null;
  confirmBulkDelete: boolean;
  onSearchChange: (val: string) => void;
  onCategoryChange: (val: string) => void;
  onStockFilterChange: (val: string) => void;
  onVisibilityChange: (val: 'all' | 'visible' | 'hidden') => void;
  onSeed: () => void;
  onAddSampleStock: () => void;
  onDismissSampleResult: () => void;
  onAddNew: () => void;
  onToggleSelectAll: () => void;
  onToggleSelect: (id: string) => void;
  onBulkAction: (action: 'delete' | 'hide' | 'show' | 'out_of_stock' | 'in_stock') => void;
  onConfirmBulkDeleteChange: (val: boolean) => void;
  onQuickQty: (item: ProductItem, rawVal: string) => void;
  onQuickStock: (item: ProductItem, next: StockStatus) => void;
  onToggleFeatured: (id: string, featured: boolean) => void;
  onToggleVisibility: (id: string, visible: boolean) => void;
  onMoveOrder: (id: string, dir: 'up' | 'down') => void;
  onDuplicate: (item: ProductItem) => void;
  onEdit: (item: ProductItem) => void;
  onAskDelete: (id: string | null) => void;
  onConfirmDelete: (item: ProductItem) => void;
}

const SAMPLE_STATUS_BADGE: Record<SampleStockStatus, { label: string; style: string }> = {
  added: {
    label: 'Added',
    style: 'border-[#3DBE6B]/60 bg-[#3DBE6B]/12 text-[#3DBE6B]',
  },
  skipped: {
    label: 'Skipped',
    style: 'border-[#FFA41B]/60 bg-[#FFA41B]/12 text-[#FFA41B]',
  },
  failed: {
    label: 'Failed',
    style: 'border-[#E0247F]/60 bg-[#E0247F]/12 text-[#E0247F]',
  },
};

const SampleStockResultPanel: React.FC<{
  summary: SampleStockSummary;
  onDismiss: () => void;
}> = ({ summary, onDismiss }) => (
  <div
    role="status"
    aria-live="polite"
    className="rounded-[12px] border border-[#1E3330] bg-[#121F1C] p-4 space-y-3"
  >
    <div className="flex items-start justify-between gap-3">
      <div>
        <p className="text-[14px] font-semibold text-[#F4EFE6] m-0">Sample stock summary</p>
        <p className="text-[12px] text-[#9DB0AA] mt-0.5 mb-0">
          {summary.addedCount} added · {summary.skippedCount} skipped · {summary.failedCount} failed
        </p>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss sample stock summary"
        className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] rounded-full border border-[#1E3330] text-[#9DB0AA] hover:border-[#FFA41B] hover:text-[#F4EFE6]"
      >
        <X size={14} />
      </button>
    </div>
    <ul className="space-y-2 m-0 p-0 list-none">
      {summary.rows.map((row) => {
        const badge = SAMPLE_STATUS_BADGE[row.status];
        return (
          <li
            key={row.slug}
            className="rounded-[10px] border border-[#1E3330] bg-[#0A1412]/70 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2"
          >
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-[#F4EFE6] m-0">
                {row.name}
                <span className="ml-2 text-[11px] font-normal uppercase tracking-[0.06em] text-[#22C7D6]">
                  {row.category}
                </span>
              </p>
              <p className="text-[12px] text-[#9DB0AA] m-0 mt-0.5">
                Qty {row.quantity} · ₹{row.price.toLocaleString('en-IN')} · {row.reason}
              </p>
            </div>
            <span
              className={`px-2.5 py-1 rounded-full border text-[10px] font-semibold uppercase tracking-[0.06em] shrink-0 ${badge.style}`}
            >
              {badge.label}
            </span>
          </li>
        );
      })}
    </ul>
  </div>
);

const CatalogFilterToolbar: React.FC<
  Pick<
    AdminCatalogTabProps,
    | 'isOwner'
    | 'catalogInitialized'
    | 'productsFromCloud'
    | 'missingDemoCount'
    | 'seeding'
    | 'addingSampleStock'
    | 'search'
    | 'categoryFilter'
    | 'stockFilter'
    | 'visibilityFilter'
    | 'onSearchChange'
    | 'onCategoryChange'
    | 'onStockFilterChange'
    | 'onVisibilityChange'
    | 'onSeed'
    | 'onAddSampleStock'
    | 'onAddNew'
  >
> = (props) => (
  <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
    <div className="flex flex-1 flex-wrap gap-2.5">
      <div className="relative flex-1 min-w-[200px] max-w-sm">
        <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#9DB0AA]" />
        <input
          type="search"
          value={props.search}
          onChange={(e) => props.onSearchChange(e.target.value)}
          placeholder="Search varieties..."
          className="w-full h-10 pl-10 pr-4 rounded-full border border-[#1E3330] bg-[#121F1C] text-[13px] text-[#F4EFE6] placeholder:text-[#9DB0AA]/70 focus:outline-none focus:border-[#FFA41B]"
        />
      </div>
      <select
        value={props.categoryFilter}
        onChange={(e) => props.onCategoryChange(e.target.value)}
        aria-label="Filter catalog by category"
        className="h-10 px-4 rounded-full border border-[#1E3330] bg-[#121F1C] text-[13px] text-[#F4EFE6] focus:outline-none focus:border-[#FFA41B]"
      >
        <option value="all">All categories</option>
        {siteConfig.categories.map((c) => (
          <option key={c.id} value={c.id}>{c.label}</option>
        ))}
      </select>
      <select
        value={props.stockFilter}
        onChange={(e) => props.onStockFilterChange(e.target.value)}
        aria-label="Filter catalog by stock status"
        className="h-10 px-4 rounded-full border border-[#1E3330] bg-[#121F1C] text-[13px] text-[#F4EFE6] focus:outline-none focus:border-[#FFA41B]"
      >
        <option value="all">All stock</option>
        <option value="in_stock">In stock</option>
        <option value="low_stock">Low stock</option>
        <option value="pre_order">Pre-order</option>
        <option value="out_of_stock">Out of stock</option>
      </select>
      <select
        value={props.visibilityFilter}
        onChange={(e) => props.onVisibilityChange(e.target.value as 'all' | 'visible' | 'hidden')}
        aria-label="Filter catalog by visibility"
        className="h-10 px-4 rounded-full border border-[#1E3330] bg-[#121F1C] text-[13px] text-[#F4EFE6] focus:outline-none focus:border-[#FFA41B]"
      >
        <option value="all">All visibility</option>
        <option value="visible">Visible only</option>
        <option value="hidden">Hidden drafts</option>
      </select>
    </div>
    <div className="flex flex-wrap items-center gap-2 shrink-0">
      {props.catalogInitialized && props.productsFromCloud && props.missingDemoCount > 0 && (
        <button
          type="button"
          disabled={props.seeding}
          onClick={props.onSeed}
          className="btn-pill btn-outline shrink-0 disabled:opacity-60"
        >
          <CloudUpload size={15} />
          <span>{props.seeding ? 'Adding demo varieties...' : `Add demo varieties (${props.missingDemoCount})`}</span>
        </button>
      )}
      {props.isOwner && (
        <button
          type="button"
          disabled={props.addingSampleStock}
          onClick={props.onAddSampleStock}
          className="btn-pill btn-outline shrink-0 disabled:opacity-60"
        >
          <PackagePlus size={15} />
          <span>{props.addingSampleStock ? 'Adding sample stock...' : 'Add sample stock'}</span>
        </button>
      )}
      <button type="button" onClick={props.onAddNew} className="btn-pill btn-primary shrink-0">
        <Plus size={16} />
        <span>Add Variety</span>
      </button>
    </div>
  </div>
);

const BulkActionBar: React.FC<{
  selectedCount: number;
  totalFiltered: number;
  allVisibleSelected: boolean;
  confirmBulkDelete: boolean;
  onToggleSelectAll: () => void;
  onBulkAction: (action: 'delete' | 'hide' | 'show' | 'out_of_stock' | 'in_stock') => void;
  onConfirmBulkDeleteChange: (val: boolean) => void;
}> = ({
  selectedCount,
  totalFiltered,
  allVisibleSelected,
  confirmBulkDelete,
  onToggleSelectAll,
  onBulkAction,
  onConfirmBulkDeleteChange,
}) => (
  <div className="rounded-[10px] border border-[#1E3330] bg-[#121F1C]/60 px-4 py-2 flex flex-wrap items-center justify-between gap-3">
    <label className="inline-flex items-center gap-2.5 min-h-[44px] cursor-pointer text-[12px] text-[#9DB0AA]">
      <input type="checkbox" checked={allVisibleSelected} onChange={onToggleSelectAll} className="w-4 h-4 accent-[#FFA41B]" />
      <span>{selectedCount > 0 ? `${selectedCount} selected` : `Select all (${totalFiltered})`}</span>
    </label>
    {selectedCount > 0 && (
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => onBulkAction('in_stock')} className="min-h-[44px] px-3.5 rounded-full border border-[#3DBE6B]/50 text-[11px] font-semibold uppercase text-[#3DBE6B] hover:bg-[#3DBE6B]/15">Mark In Stock</button>
        <button type="button" onClick={() => onBulkAction('out_of_stock')} className="min-h-[44px] px-3.5 rounded-full border border-[#FFA41B]/50 text-[11px] font-semibold uppercase text-[#FFA41B] hover:bg-[#FFA41B]/15">Mark Out of Stock</button>
        <button type="button" onClick={() => onBulkAction('show')} className="min-h-[44px] px-3.5 rounded-full border border-[#22C7D6]/50 text-[11px] font-semibold uppercase text-[#22C7D6] hover:bg-[#22C7D6]/15">Show</button>
        <button type="button" onClick={() => onBulkAction('hide')} className="min-h-[44px] px-3.5 rounded-full border border-[#1E3330] text-[11px] font-semibold uppercase text-[#9DB0AA] hover:text-[#F4EFE6]">Hide</button>
        {confirmBulkDelete ? (
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={() => onBulkAction('delete')} className="min-h-[44px] px-3.5 rounded-full bg-[#E0247F] text-[#F4EFE6] text-[11px] font-semibold uppercase">Confirm Delete ({selectedCount})</button>
            <button type="button" onClick={() => onConfirmBulkDeleteChange(false)} className="min-h-[44px] px-3 rounded-full border border-[#1E3330] text-[11px] text-[#9DB0AA]">Cancel</button>
          </div>
        ) : (
          <button type="button" onClick={() => onConfirmBulkDeleteChange(true)} className="min-h-[44px] px-3.5 rounded-full border border-[#E0247F]/50 text-[11px] font-semibold uppercase text-[#E0247F] hover:bg-[#E0247F]/15">Delete Selected</button>
        )}
      </div>
    )}
  </div>
);

export const AdminCatalogTab: React.FC<AdminCatalogTabProps> = (props) => (
  <div className="space-y-4">
    {(!props.catalogInitialized || !props.productsFromCloud) && (
      <div className="rounded-[12px] border border-[#FFA41B]/55 bg-[#FFA41B]/10 p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <p className="text-[15px] font-semibold text-[#F4EFE6] m-0">Initialize Live Cloud Catalog</p>
          <p className="text-[13px] text-[#9DB0AA] mt-1 mb-0">
            Your store is currently displaying the {DEFAULT_PRODUCTS.length} built-in demo varieties. Import them into Firestore in one click to switch to live cloud sync.
          </p>
        </div>
        <button type="button" disabled={props.seeding} onClick={props.onSeed} className="btn-pill btn-primary shrink-0 disabled:opacity-60">
          <CloudUpload size={15} />
          <span>{props.seeding ? 'Syncing...' : `Seed ${DEFAULT_PRODUCTS.length} Demo Varieties`}</span>
        </button>
      </div>
    )}

    <CatalogFilterToolbar {...props} />
    {props.sampleStockResult && (
      <SampleStockResultPanel
        summary={props.sampleStockResult}
        onDismiss={props.onDismissSampleResult}
      />
    )}
    <BulkActionBar
      selectedCount={props.selectedIds.length}
      totalFiltered={props.filteredProducts.length}
      allVisibleSelected={props.allVisibleSelected}
      confirmBulkDelete={props.confirmBulkDelete}
      onToggleSelectAll={props.onToggleSelectAll}
      onBulkAction={props.onBulkAction}
      onConfirmBulkDeleteChange={props.onConfirmBulkDeleteChange}
    />

    {props.filteredProducts.length === 0 ? (
      <div className="rounded-[12px] border border-[#1E3330] bg-[#121F1C] p-10 text-center">
        <p className="text-[15px] font-medium text-[#F4EFE6] m-0">No varieties match your filters</p>
        <p className="text-[13px] text-[#9DB0AA] mt-1.5 mb-0">Clear your search or add a new fish variety to the store.</p>
      </div>
    ) : (
      <div className="space-y-3">
        {props.filteredProducts.map((item, idx) => (
          <AdminProductRow
            key={item.id}
            item={item}
            idx={idx}
            totalFiltered={props.filteredProducts.length}
            isFiltered={props.isFiltered}
            isSelected={props.selectedIds.includes(item.id)}
            confirmDeleteId={props.confirmDeleteId}
            onToggleSelect={props.onToggleSelect}
            onQuickQty={props.onQuickQty}
            onQuickStock={props.onQuickStock}
            onToggleFeatured={props.onToggleFeatured}
            onToggleVisibility={props.onToggleVisibility}
            onMoveOrder={props.onMoveOrder}
            onDuplicate={props.onDuplicate}
            onEdit={props.onEdit}
            onAskDelete={props.onAskDelete}
            onConfirmDelete={props.onConfirmDelete}
          />
        ))}
      </div>
    )}
  </div>
);
