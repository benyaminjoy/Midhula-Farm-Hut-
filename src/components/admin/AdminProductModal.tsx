import React, { useEffect, useState } from 'react';
import { Eye, Star, X } from 'lucide-react';
import { CategoryId, siteConfig, StockStatus } from '../../config/siteConfig';
import type { ProductItem } from '../../types';
import { deriveSmartStockStatus, sanitizeSlug } from '../../utils/catalogData';
import { useAdminFirebase } from './AdminFirebaseContext';
import { AdminProductImages } from './AdminProductImages';

interface AdminProductModalProps {
  product: ProductItem | null;
  isNew: boolean;
  onClose: () => void;
  onSave: (product: ProductItem, isNew: boolean) => Promise<void>;
}

const INPUT_CLS =
  'w-full min-h-[44px] px-3.5 rounded-[10px] border border-[#1E3330] bg-[#121F1C] text-[14px] text-[#F4EFE6] focus:outline-none focus:border-[#FFA41B]';

interface ModalFormState {
  name: string; nameMl: string; slug: string; category: CategoryId; stockStatus: StockStatus;
  quantityStr: string; showQuantity: boolean; manualStockOverride: boolean; visible: boolean;
  featured: boolean; priceStr: string; featuredRank: string; addedOrder: string;
  note: string; description: string; whatsappMessage: string; images: string[];
}

function parseOptionalInt(raw: string, max: number, errorMsg: string): number | null {
  if (raw.trim() === '') return null;
  const n = Number(raw);
  if (Number.isNaN(n) || n < 0) throw new Error(errorMsg);
  return Math.min(max, Math.round(n));
}

function buildValidatedProduct(productId: string, isNew: boolean, s: ModalFormState): ProductItem {
  const cleanName = s.name.trim();
  if (cleanName.length < 2) throw new Error('Please enter a variety name (at least 2 characters).');
  const price = parseOptionalInt(s.priceStr, 1000000, 'Price must be a valid non-negative number, or left empty for Ask on WhatsApp.');
  const quantity = parseOptionalInt(s.quantityStr, 100000, 'Stock quantity must be 0 or higher, or left blank.');
  const finalSlug = sanitizeSlug(s.slug || cleanName);
  return {
    id: isNew ? finalSlug : productId,
    slug: finalSlug,
    name: cleanName.slice(0, 120),
    nameMl: s.nameMl.trim().slice(0, 160),
    category: s.category,
    images: s.images.slice(0, 6),
    note: s.note.trim().slice(0, 220),
    description: s.description.trim().slice(0, 1200),
    price,
    stockStatus: deriveSmartStockStatus(quantity, s.stockStatus, s.manualStockOverride),
    quantity,
    showQuantity: quantity !== null && s.showQuantity,
    manualStockOverride: s.manualStockOverride,
    visible: s.visible,
    featured: s.featured,
    featuredRank: Math.max(0, Math.min(10000, Number(s.featuredRank) || 10)),
    addedOrder: Math.max(0, Math.min(10000000000000, Number(s.addedOrder) || Date.now())),
    whatsappMessage: s.whatsappMessage.trim().slice(0, 400) || `Hi ${siteConfig.business.name}, I'd like to ask about ${cleanName} availability and price.`,
  };
}

const ProductFlagsGrid: React.FC<{
  visible: boolean; featured: boolean; showQuantity: boolean; manualStockOverride: boolean;
  quantityStr: string; stockStatus: StockStatus;
  onVisible: (v: boolean) => void; onFeatured: (v: boolean) => void;
  onShowQty: (v: boolean) => void; onManualOverride: (v: boolean) => void;
  onStockStatus: (s: StockStatus) => void;
}> = (p) => (
  <div className="rounded-[12px] border border-[#1E3330] bg-[#121F1C]/50 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
    <label className="inline-flex items-center gap-2.5 cursor-pointer text-[13px] text-[#F4EFE6]">
      <input type="checkbox" checked={p.visible} onChange={(e) => p.onVisible(e.target.checked)} className="w-4 h-4 accent-[#3DBE6B]" />
      <Eye size={14} className="text-[#3DBE6B]" /><span>Visible on live store</span>
    </label>
    <label className="inline-flex items-center gap-2.5 cursor-pointer text-[13px] text-[#F4EFE6]">
      <input type="checkbox" checked={p.featured} onChange={(e) => p.onFeatured(e.target.checked)} className="w-4 h-4 accent-[#FFA41B]" />
      <Star size={14} className="text-[#FFA41B]" /><span>Featured variety (priority)</span>
    </label>
    <label className="inline-flex items-center gap-2.5 cursor-pointer text-[13px] text-[#F4EFE6]">
      <input type="checkbox" checked={p.showQuantity} disabled={p.quantityStr.trim() === ''} onChange={(e) => p.onShowQty(e.target.checked)} className="w-4 h-4 accent-[#22C7D6] disabled:opacity-40" />
      <span className={p.quantityStr.trim() === '' ? 'text-[#9DB0AA]/60' : ''}>Show remaining count to shoppers</span>
    </label>
    <label className="inline-flex items-center gap-2.5 cursor-pointer text-[13px] text-[#F4EFE6]">
      <input
        type="checkbox"
        checked={!p.manualStockOverride}
        onChange={(e) => {
          const auto = e.target.checked;
          p.onManualOverride(!auto);
          if (auto && p.quantityStr.trim() !== '' && Number(p.quantityStr) >= 0) {
            p.onStockStatus(deriveSmartStockStatus(Math.round(Number(p.quantityStr)), p.stockStatus, false));
          }
        }}
        className="w-4 h-4 accent-[#FFA41B]"
      />
      <span>Auto-set status from quantity (0=Out, 1–3=Low)</span>
    </label>
  </div>
);

const ProductMetaFields: React.FC<{
  isNew: boolean; name: string; nameMl: string; slug: string; category: CategoryId;
  priceStr: string; quantityStr: string; stockStatus: StockStatus;
  onName: (v: string) => void; onNameMl: (v: string) => void; onSlug: (v: string) => void;
  onCategory: (c: CategoryId) => void; onPrice: (v: string) => void; onQty: (v: string) => void;
  onStock: (s: StockStatus) => void;
}> = (p) => (
  <>
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
      <div>
        <label htmlFor="admin-prod-name" className="block label-text !text-[11px] text-[#9DB0AA] mb-1.5">Variety Name (English) *</label>
        <input id="admin-prod-name" type="text" required maxLength={120} value={p.name} onChange={(e) => p.onName(e.target.value)} placeholder="e.g., Full Red Albino Guppy" className={INPUT_CLS} />
      </div>
      <div>
        <label htmlFor="admin-prod-name-ml" className="block label-text !text-[11px] text-[#9DB0AA] mb-1.5">Malayalam Name (Optional)</label>
        <input id="admin-prod-name-ml" type="text" maxLength={160} value={p.nameMl} onChange={(e) => p.onNameMl(e.target.value)} placeholder="e.g., റോയൽ ബ്ലൂ ബെറ്റ" className={INPUT_CLS} />
      </div>
      <div>
        <label htmlFor="admin-prod-slug" className="block label-text !text-[11px] text-[#9DB0AA] mb-1.5">URL Slug {p.isNew ? '(Auto)' : '(Locked ID)'}</label>
        <input id="admin-prod-slug" type="text" required maxLength={100} disabled={!p.isNew} value={p.slug} onChange={(e) => p.onSlug(e.target.value)} className={`${INPUT_CLS} text-[13px] text-[#9DB0AA] disabled:opacity-65`} />
      </div>
    </div>
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <div>
        <label htmlFor="admin-prod-category" className="block label-text !text-[11px] text-[#9DB0AA] mb-1.5">Category</label>
        <select id="admin-prod-category" value={p.category} onChange={(e) => p.onCategory(e.target.value as CategoryId)} className={INPUT_CLS}>
          {siteConfig.categories.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="admin-prod-price" className="block label-text !text-[11px] text-[#9DB0AA] mb-1.5">Price ₹ (blank = WhatsApp)</label>
        <input id="admin-prod-price" type="number" min={0} max={1000000} step={1} value={p.priceStr} onChange={(e) => p.onPrice(e.target.value)} placeholder="Ask on WhatsApp" className={`${INPUT_CLS} placeholder:text-[#9DB0AA]/60`} />
      </div>
      <div>
        <label htmlFor="admin-prod-qty" className="block label-text !text-[11px] text-[#9DB0AA] mb-1.5">Quantity (Optional)</label>
        <input id="admin-prod-qty" type="number" min={0} max={100000} step={1} value={p.quantityStr} onChange={(e) => p.onQty(e.target.value)} placeholder="Uncounted" className={`${INPUT_CLS} placeholder:text-[#9DB0AA]/60`} />
      </div>
      <div>
        <label htmlFor="admin-prod-stock" className="block label-text !text-[11px] text-[#9DB0AA] mb-1.5">Stock Status</label>
        <select id="admin-prod-stock" value={p.stockStatus} onChange={(e) => p.onStock(e.target.value as StockStatus)} className={INPUT_CLS}>
          <option value="in_stock">In stock</option>
          <option value="low_stock">Low stock</option>
          <option value="pre_order">Pre-order</option>
          <option value="out_of_stock">Out of stock</option>
        </select>
      </div>
    </div>
  </>
);

function productToFormState(p: ProductItem): ModalFormState {
  return {
    name: p.name, nameMl: p.nameMl || '', slug: p.slug, category: (p.category as CategoryId) || 'guppy',
    stockStatus: p.stockStatus || 'in_stock', quantityStr: typeof p.quantity === 'number' ? String(p.quantity) : '',
    showQuantity: Boolean(p.showQuantity), manualStockOverride: Boolean(p.manualStockOverride),
    visible: p.visible !== false, featured: Boolean(p.featured),
    priceStr: typeof p.price === 'number' ? String(p.price) : '',
    featuredRank: String(p.featuredRank ?? 10), addedOrder: String(p.addedOrder ?? 20),
    note: p.note || '', description: p.description || '', whatsappMessage: p.whatsappMessage || '', images: p.images || [],
  };
}

const ProductTextFields: React.FC<{
  form: ModalFormState;
  patch: (partial: Partial<ModalFormState>) => void;
}> = ({ form, patch }) => (
  <>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <div>
        <label htmlFor="admin-prod-rank" className="block label-text !text-[11px] text-[#9DB0AA] mb-1.5">Display Order Rank (lower = first)</label>
        <input id="admin-prod-rank" type="number" min={0} max={10000} value={form.featuredRank} onChange={(e) => patch({ featuredRank: e.target.value })} className={INPUT_CLS} />
      </div>
      <div>
        <label htmlFor="admin-prod-added" className="block label-text !text-[11px] text-[#9DB0AA] mb-1.5">Newest Sort Order (higher = newer)</label>
        <input id="admin-prod-added" type="number" min={0} max={10000000000000} value={form.addedOrder} onChange={(e) => patch({ addedOrder: e.target.value })} className={INPUT_CLS} />
      </div>
    </div>
    <div>
      <label htmlFor="admin-prod-note" className="block label-text !text-[11px] text-[#9DB0AA] mb-1.5">Short Card Note ({form.note.length}/220)</label>
      <input id="admin-prod-note" type="text" maxLength={220} value={form.note} onChange={(e) => patch({ note: e.target.value })} placeholder="One-line summary shown on the product card" className={INPUT_CLS} />
    </div>
    <div>
      <label htmlFor="admin-prod-desc" className="block label-text !text-[11px] text-[#9DB0AA] mb-1.5">Detailed Quick View Description ({form.description.length}/1200)</label>
      <textarea id="admin-prod-desc" rows={3} maxLength={1200} value={form.description} onChange={(e) => patch({ description: e.target.value })} placeholder="Tank suitability, temperament, care tips..." className="w-full p-3.5 rounded-[10px] border border-[#1E3330] bg-[#121F1C] text-[14px] text-[#F4EFE6] focus:outline-none focus:border-[#FFA41B] resize-y" />
    </div>
  </>
);

export const AdminProductModal: React.FC<AdminProductModalProps> = ({ product, isNew, onClose, onSave }) => {
  const { uploadProductImage } = useAdminFirebase();
  const [form, setForm] = useState<ModalFormState>(() => productToFormState(product || { id: '', slug: '', name: '', category: 'betta', images: [], note: '', description: '', price: null, stockStatus: 'in_stock', featuredRank: 10, addedOrder: 20, whatsappMessage: '' }));
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const patch = (partial: Partial<ModalFormState>) => setForm((prev) => ({ ...prev, ...partial }));

  useEffect(() => {
    if (!product) return;
    setForm(productToFormState(product));
    setUploadProgress(null);
    setError(null);
  }, [product]);

  if (!product) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null); setSaving(true);
    try {
      await onSave(buildValidatedProduct(product.id, isNew, form), isNew);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save product.');
    } finally { setSaving(false); }
  };

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="admin-product-modal-title" className="fixed inset-0 z-[120] bg-[#050B0A]/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <button type="button" tabIndex={-1} aria-label="Close editor backdrop" onClick={onClose} className="fixed inset-0 w-full h-full bg-transparent border-0 p-0 cursor-default" />
      <div className="relative z-10 w-full max-w-3xl rounded-[14px] border border-[#1E3330] bg-[#0A1412] shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        <div className="px-6 py-4 border-b border-[#1E3330] flex items-center justify-between gap-4 shrink-0">
          <div>
            <p className="label-text !text-[11px] text-[#FFA41B] m-0">{isNew ? 'NEW STORE VARIETY' : 'EDIT VARIETY'}</p>
            <h2 id="admin-product-modal-title" className="text-[20px] font-semibold text-[#F4EFE6] m-0 mt-0.5">{isNew ? 'Add Fish or Supply' : product.name}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close editor" className="flex items-center justify-center min-w-[44px] min-h-[44px] rounded-full border border-[#1E3330] text-[#9DB0AA] hover:border-[#FFA41B] hover:text-[#FFA41B]"><X size={18} /></button>
        </div>
        <form onSubmit={handleSubmit} className="overflow-y-auto p-6 space-y-5">
          {error && <div className="rounded-[10px] border border-[#E0247F]/60 bg-[#E0247F]/12 px-4 py-3 text-[13px] text-[#F4EFE6]">{error}</div>}
          <ProductMetaFields
            isNew={isNew} name={form.name} nameMl={form.nameMl} slug={form.slug} category={form.category} priceStr={form.priceStr} quantityStr={form.quantityStr} stockStatus={form.stockStatus}
            onName={(v) => patch(isNew ? { name: v, slug: sanitizeSlug(v) } : { name: v })} onNameMl={(v) => patch({ nameMl: v })} onSlug={(v) => patch({ slug: v })} onCategory={(c) => patch({ category: c })} onPrice={(v) => patch({ priceStr: v })}
            onQty={(v) => patch({ quantityStr: v, stockStatus: v.trim() !== '' && Number(v) >= 0 ? deriveSmartStockStatus(Math.round(Number(v)), form.stockStatus, form.manualStockOverride) : form.stockStatus })}
            onStock={(s) => patch({ stockStatus: s, manualStockOverride: form.quantityStr.trim() !== '' && s !== 'pre_order' ? true : form.manualStockOverride })}
          />
          <ProductFlagsGrid visible={form.visible} featured={form.featured} showQuantity={form.showQuantity} manualStockOverride={form.manualStockOverride} quantityStr={form.quantityStr} stockStatus={form.stockStatus} onVisible={(v) => patch({ visible: v })} onFeatured={(v) => patch({ featured: v })} onShowQty={(v) => patch({ showQuantity: v })} onManualOverride={(v) => patch({ manualStockOverride: v })} onStockStatus={(s) => patch({ stockStatus: s })} />
          <ProductTextFields form={form} patch={patch} />
          <AdminProductImages images={form.images} productName={form.name} productSlug={form.slug} productId={product.id} category={form.category} uploadProgress={uploadProgress} onImagesChange={(u) => setForm((prev) => ({ ...prev, images: typeof u === 'function' ? u(prev.images) : u }))} onUploadProgress={setUploadProgress} onError={setError} onUploadImage={uploadProductImage} />
          <div>
            <label className="block label-text !text-[11px] text-[#9DB0AA] mb-1.5">WhatsApp Enquiry Message ({form.whatsappMessage.length}/400)</label>
            <input type="text" maxLength={400} value={form.whatsappMessage} onChange={(e) => patch({ whatsappMessage: e.target.value })} placeholder="Hi Midhula Farm Hut, I'd like to ask about..." className={`${INPUT_CLS} text-[13px]`} />
          </div>
          <div className="pt-3 border-t border-[#1E3330] flex flex-wrap items-center justify-end gap-3">
            <button type="button" onClick={onClose} className="btn-pill btn-outline !min-h-[44px] !border-[#1E3330] !text-[#9DB0AA] hover:!text-[#0A1412]">Cancel</button>
            <button type="submit" disabled={saving || uploadProgress !== null} className="btn-pill btn-primary !min-h-[44px] disabled:opacity-60">{saving ? 'Saving...' : isNew ? 'Create Variety' : 'Save Changes'}</button>
          </div>
        </form>
      </div>
    </div>
  );
};
