import React from 'react';
import { ArrowDown, ArrowUp, Copy, Edit3, Eye, EyeOff, Star, Trash2 } from 'lucide-react';
import { siteConfig, StockStatus } from '../../config/siteConfig';
import type { ProductItem } from '../../types';
import { ProductImage } from '../ProductImage';

export interface AdminProductRowProps {
  item: ProductItem;
  idx: number;
  totalFiltered: number;
  isFiltered: boolean;
  isSelected: boolean;
  confirmDeleteId: string | null;
  onToggleSelect: (id: string) => void;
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

const ProductRowMeta: React.FC<{
  item: ProductItem;
  isSelected: boolean;
  onToggleSelect: () => void;
}> = ({ item, isSelected, onToggleSelect }) => {
  const isHidden = item.visible === false;
  return (
    <div className="flex items-center gap-3 min-w-0">
      <input
        type="checkbox"
        checked={isSelected}
        onChange={onToggleSelect}
        aria-label={`Select ${item.name}`}
        className="w-4 h-4 accent-[#FFA41B] shrink-0"
      />
      <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-[10px] overflow-hidden border border-[#1E3330] shrink-0">
        <ProductImage
          src={item.images[0]}
          alt={item.name}
          category={item.category}
          width={120}
          height={120}
          className="w-full h-full"
        />
      </div>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="label-text !text-[10px] text-[#22C7D6]">{item.category}</span>
          <span className="text-[11px] text-[#9DB0AA]">#{item.featuredRank}</span>
          {isHidden && (
            <span className="px-2 py-0.5 rounded-full border border-[#E0247F]/50 bg-[#E0247F]/12 text-[10px] uppercase tracking-[0.06em] text-[#E0247F]">
              Hidden
            </span>
          )}
          {item.featured && (
            <span className="px-2 py-0.5 rounded-full border border-[#FFA41B]/50 bg-[#FFA41B]/12 text-[10px] uppercase tracking-[0.06em] text-[#FFA41B]">
              Featured
            </span>
          )}
        </div>
        <h3 className="text-[15px] sm:text-[16px] font-semibold text-[#F4EFE6] m-0 truncate">
          {item.name}
          {item.nameMl ? (
            <span className="text-[12px] font-normal text-[#9DB0AA] ml-2">({item.nameMl})</span>
          ) : null}
        </h3>
        <p className="text-[12px] text-[#FFA41B] font-semibold m-0 mt-0.5">
          {typeof item.price === 'number'
            ? `₹${item.price.toLocaleString('en-IN')}`
            : siteConfig.defaultCopy.priceFallback}
          {typeof item.quantity === 'number' && (
            <span className="text-[#9DB0AA] font-normal ml-2">· Qty: {item.quantity}</span>
          )}
        </p>
      </div>
    </div>
  );
};

const ProductRowDeleteControl: React.FC<{
  item: ProductItem; confirming: boolean;
  onAskDelete: (id: string | null) => void; onConfirmDelete: (item: ProductItem) => void;
}> = ({ item, confirming, onAskDelete, onConfirmDelete }) => confirming ? (
  <div className="flex items-center gap-1.5">
    <button type="button" onClick={() => onConfirmDelete(item)} className="min-h-[44px] px-3.5 rounded-full bg-[#E0247F] text-[#F4EFE6] text-[11px] font-semibold uppercase">Delete</button>
    <button type="button" onClick={() => onAskDelete(null)} className="min-h-[44px] px-3 rounded-full border border-[#1E3330] text-[#9DB0AA] text-[11px]">Cancel</button>
  </div>
) : (
  <button type="button" onClick={() => onAskDelete(item.id)} aria-label={`Delete ${item.name}`} className="flex items-center justify-center min-w-[44px] min-h-[44px] rounded-full border border-[#1E3330] text-[#9DB0AA] hover:border-[#E0247F] hover:text-[#E0247F]">
    <Trash2 size={15} />
  </button>
);

const ProductRowActions: React.FC<AdminProductRowProps> = (props) => {
  const { item, idx, totalFiltered, isFiltered, confirmDeleteId } = props;
  const isHidden = item.visible === false;
  return (
    <div className="flex flex-wrap items-center gap-2 justify-end">
      <input type="number" min={0} max={100000} defaultValue={typeof item.quantity === 'number' ? item.quantity : ''} key={`${item.id}-${item.quantity ?? 'none'}`} onBlur={(e) => props.onQuickQty(item, e.target.value)} placeholder="Qty" aria-label={`Stock quantity for ${item.name}`} className="w-20 min-h-[44px] px-2.5 rounded-full border border-[#1E3330] bg-[#0A1412] text-[12px] text-[#F4EFE6] text-center tabular-nums focus:outline-none focus:border-[#FFA41B]" />
      <select aria-label={`Stock status for ${item.name}`} value={item.stockStatus} onChange={(e) => props.onQuickStock(item, e.target.value as StockStatus)} className="min-h-[44px] px-3 rounded-full border border-[#1E3330] bg-[#0A1412] text-[12px] font-medium uppercase tracking-[0.05em] text-[#F4EFE6] focus:outline-none focus:border-[#FFA41B]">
        <option value="in_stock">In stock</option>
        <option value="low_stock">Low stock</option>
        <option value="pre_order">Pre-order</option>
        <option value="out_of_stock">Out of stock</option>
      </select>
      <button type="button" onClick={() => props.onToggleFeatured(item.id, !item.featured)} aria-label={item.featured ? `Unfeature ${item.name}` : `Feature ${item.name}`} className={`flex items-center justify-center min-w-[44px] min-h-[44px] rounded-full border transition-colors ${item.featured ? 'border-[#FFA41B] bg-[#FFA41B]/15 text-[#FFA41B]' : 'border-[#1E3330] text-[#9DB0AA] hover:border-[#FFA41B]'}`}>
        <Star size={15} className={item.featured ? 'fill-[#FFA41B]' : ''} />
      </button>
      <button type="button" onClick={() => props.onToggleVisibility(item.id, isHidden)} aria-label={isHidden ? `Show ${item.name} on store` : `Hide ${item.name} from store`} className={`flex items-center justify-center min-w-[44px] min-h-[44px] rounded-full border transition-colors ${isHidden ? 'border-[#E0247F]/60 text-[#E0247F]' : 'border-[#1E3330] text-[#3DBE6B] hover:border-[#FFA41B]'}`}>
        {isHidden ? <EyeOff size={15} /> : <Eye size={15} />}
      </button>
      {!isFiltered && (
        <div className="flex items-center gap-1">
          <button type="button" disabled={idx === 0} onClick={() => props.onMoveOrder(item.id, 'up')} aria-label={`Move ${item.name} up`} className="flex items-center justify-center min-w-[44px] min-h-[44px] rounded-full border border-[#1E3330] text-[#9DB0AA] hover:border-[#FFA41B] hover:text-[#FFA41B] disabled:opacity-30"><ArrowUp size={14} /></button>
          <button type="button" disabled={idx === totalFiltered - 1} onClick={() => props.onMoveOrder(item.id, 'down')} aria-label={`Move ${item.name} down`} className="flex items-center justify-center min-w-[44px] min-h-[44px] rounded-full border border-[#1E3330] text-[#9DB0AA] hover:border-[#FFA41B] hover:text-[#FFA41B] disabled:opacity-30"><ArrowDown size={14} /></button>
        </div>
      )}
      <button type="button" onClick={() => props.onDuplicate(item)} aria-label={`Duplicate ${item.name}`} className="flex items-center justify-center min-w-[44px] min-h-[44px] rounded-full border border-[#1E3330] text-[#9DB0AA] hover:border-[#22C7D6] hover:text-[#22C7D6]"><Copy size={15} /></button>
      <button type="button" onClick={() => props.onEdit(item)} className="btn-pill btn-outline !min-h-[44px] !px-3.5 !text-[12px]"><Edit3 size={13} /><span>Edit</span></button>
      <ProductRowDeleteControl item={item} confirming={confirmDeleteId === item.id} onAskDelete={props.onAskDelete} onConfirmDelete={props.onConfirmDelete} />
    </div>
  );
};

export const AdminProductRow: React.FC<AdminProductRowProps> = (props) => {
  const { item, isSelected } = props;
  const isHidden = item.visible === false;
  const borderCls = isSelected
    ? 'border-[#FFA41B]'
    : isHidden
      ? 'border-[#1E3330]/60 opacity-75'
      : 'border-[#1E3330] hover:border-[#FFA41B]/45';

  return (
    <div className={`rounded-[12px] border bg-[#121F1C] p-3.5 sm:p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4 transition-colors ${borderCls}`}>
      <ProductRowMeta item={item} isSelected={isSelected} onToggleSelect={() => props.onToggleSelect(item.id)} />
      <ProductRowActions {...props} />
    </div>
  );
};
