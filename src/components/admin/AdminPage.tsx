import React, { useMemo, useRef, useState } from 'react';
import { ArrowLeft, Fish, History, LogOut, RotateCcw, Settings, Users } from 'lucide-react';
import { siteConfig, StockStatus } from '../../config/siteConfig';
import type { ProductItem } from '../../types';
import { DEFAULT_PRODUCTS, formatRelativeTime, sanitizeSlug } from '../../utils/catalogData';
import { resolveResponsiveImage } from '../../utils/responsiveImage';
import { AdminActivityTab } from './AdminActivityTab';
import { AdminLoadingGate, AdminSignedOutGate, AdminUnauthorizedGate } from './AdminAuthGate';
import { AdminCatalogTab } from './AdminCatalogTab';
import { AdminFirebaseProvider, useAdminFirebase } from './AdminFirebaseContext';
import { AdminProductModal } from './AdminProductModal';
import { AdminSettingsTab } from './AdminSettingsTab';
import { AdminStats, AdminStatsStrip } from './AdminStatsStrip';
import { AdminTeamTab } from './AdminTeamTab';
import type { SampleStockSummary } from './sampleStock';

interface AdminPageProps {
  onBackToStore: () => void;
}

type AdminTab = 'catalog' | 'settings' | 'activity' | 'team';

const EMPTY_NEW_PRODUCT: ProductItem = {
  id: '', slug: '', name: '', nameMl: '', category: 'betta', images: [], note: '', description: '',
  price: null, stockStatus: 'in_stock', quantity: null, showQuantity: false, manualStockOverride: false,
  visible: true, featured: false, featuredRank: 15, addedOrder: 20, whatsappMessage: '',
};

function computeInventoryStats(items: ProductItem[]): AdminStats {
  const visibleCount = items.filter((p) => p.visible !== false).length;
  return {
    total: items.length,
    visibleCount,
    hiddenCount: items.length - visibleCount,
    inStock: items.filter((p) => p.stockStatus === 'in_stock').length,
    lowStock: items.filter((p) => p.stockStatus === 'low_stock').length,
    outOfStock: items.filter((p) => p.stockStatus === 'out_of_stock').length,
  };
}

function filterAndSortCatalog(
  items: ProductItem[], search: string, categoryFilter: string, stockFilter: string, visibilityFilter: string
) {
  const q = search.trim().toLowerCase();
  return [...items]
    .filter((p) => {
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (stockFilter !== 'all' && p.stockStatus !== stockFilter) return false;
      if (visibilityFilter === 'visible' && p.visible === false) return false;
      if (visibilityFilter === 'hidden' && p.visible !== false) return false;
      return !q || `${p.name} ${p.nameMl || ''} ${p.category} ${p.note}`.toLowerCase().includes(q);
    })
    .sort((a, b) => (a.featuredRank || 999) - (b.featuredRank || 999));
}

const AdminHeaderBar: React.FC<{
  userRole: string;
  userEmail: string | null;
  lastStockUpdatedAt: number | null;
  onBackToStore: () => void;
  onSignOut: () => void;
}> = ({ userRole, userEmail, lastStockUpdatedAt, onBackToStore, onSignOut }) => (
  <header className="sticky top-0 z-40 border-b border-[#1E3330] bg-[#050B0A]/95 backdrop-blur-md">
    <div className="site-container h-16 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <img {...resolveResponsiveImage(siteConfig.business.logoPath, 'thumbnail')} sizes="40px" alt={siteConfig.business.name} width={40} height={40} decoding="async" className="w-10 h-10 rounded-full border border-[#FFA41B]/45 object-cover shrink-0" />
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <p className="label-text !text-[10px] text-[#FFA41B] m-0">MIDHULA FARM HUT</p>
            <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full border border-[#1E3330] bg-[#121F1C] text-[10px] font-semibold uppercase tracking-[0.06em] text-[#22C7D6]">{userRole}</span>
          </div>
          <h1 className="text-[17px] sm:text-[19px] font-bold uppercase tracking-[0.04em] text-[#F4EFE6] m-0 truncate">Admin Dashboard</h1>
        </div>
      </div>
      <div className="flex items-center gap-2.5">
        {lastStockUpdatedAt && <span className="hidden xl:inline-block text-[11px] text-[#9DB0AA]">Stock updated {formatRelativeTime(lastStockUpdatedAt)}</span>}
        <span className="hidden md:inline-block text-[12px] text-[#9DB0AA] truncate max-w-[180px]">{userEmail}</span>
        <button type="button" onClick={onBackToStore} className="btn-pill btn-outline !min-h-[44px] !min-w-[44px] !px-3.5 !text-[12px]">
          <ArrowLeft size={14} />
          <span className="hidden sm:inline">Live Store</span>
        </button>
        <button type="button" onClick={onSignOut} aria-label="Sign out of admin" className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-full border border-[#1E3330] text-[#9DB0AA] hover:border-[#E0247F] hover:text-[#E0247F]">
          <LogOut size={16} />
        </button>
      </div>
    </div>
  </header>
);

const AdminStatusBanners: React.FC<{
  idleWarningSeconds: number | null;
  undoDeletedItem: ProductItem | null;
  statusFeedback: string | null;
  errorFeedback: string | null;
  onStaySignedIn: () => void;
  onUndoDelete: () => void;
}> = ({ idleWarningSeconds, undoDeletedItem, statusFeedback, errorFeedback, onStaySignedIn, onUndoDelete }) => (
  <>
    {idleWarningSeconds !== null && (
      <div role="alert" className="rounded-[12px] border border-[#FFA41B] bg-[#FFA41B]/12 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13px] font-medium text-[#F4EFE6] m-0">
          Admin session locking in <strong className="text-[#FFA41B] tabular-nums">{idleWarningSeconds}s</strong> due to inactivity
        </p>
        <button type="button" onClick={onStaySignedIn} className="btn-pill btn-primary !min-h-[44px] !px-4 !text-[12px]">Stay Signed In</button>
      </div>
    )}
    {errorFeedback && (
      <div role="alert" className="rounded-[10px] border border-[#E0247F]/60 bg-[#E0247F]/12 px-4 py-3 text-[13px] font-medium text-[#F4EFE6]">
        {errorFeedback}
      </div>
    )}
    {undoDeletedItem && (
      <div role="status" className="rounded-[12px] border border-[#FFA41B]/70 bg-[#121F1C] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13px] text-[#F4EFE6] m-0">Removed <strong>&ldquo;{undoDeletedItem.name}&rdquo;</strong> from the catalog</p>
        <button type="button" onClick={onUndoDelete} className="btn-pill btn-primary !min-h-[44px] !px-4 !text-[12px]">
          <RotateCcw size={13} />
          <span>Undo Delete</span>
        </button>
      </div>
    )}
    {statusFeedback && (
      <div role="status" className="rounded-[10px] border border-[#3DBE6B]/60 bg-[#3DBE6B]/12 px-4 py-3 text-[13px] font-medium text-[#3DBE6B]">
        {statusFeedback}
      </div>
    )}
  </>
);

const AdminTabStrip: React.FC<{
  activeTab: AdminTab;
  isBootstrappedAdmin: boolean;
  onSelect: (tab: AdminTab) => void;
}> = ({ activeTab, isBootstrappedAdmin, onSelect }) => {
  const tabs: { id: AdminTab; label: string; icon: typeof Fish }[] = [
    { id: 'catalog', label: 'Catalog & Stock', icon: Fish },
    { id: 'settings', label: 'Farm Settings', icon: Settings },
    { id: 'activity', label: 'Activity Log', icon: History },
    ...(isBootstrappedAdmin ? [{ id: 'team' as AdminTab, label: 'Team Access', icon: Users }] : []),
  ];
  return (
    <div role="tablist" aria-label="Admin sections" className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 border-b border-[#1E3330]">
      {tabs.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={activeTab === id}
          onClick={() => onSelect(id)}
          className={`inline-flex items-center gap-2 h-11 px-4 border-b-2 text-[13px] font-semibold uppercase tracking-[0.06em] whitespace-nowrap transition-colors ${
            activeTab === id ? 'border-[#FFA41B] text-[#FFA41B]' : 'border-transparent text-[#9DB0AA] hover:text-[#F4EFE6]'
          }`}
        >
          <Icon size={15} aria-hidden="true" />
          <span>{label}</span>
        </button>
      ))}
    </div>
  );
};

function useAdminCatalogActions(notify: (msg: string) => void, onError: (msg: string) => void) {
  const fb = useAdminFirebase();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [addingSampleStock, setAddingSampleStock] = useState(false);
  const [sampleStockResult, setSampleStockResult] = useState<SampleStockSummary | null>(null);
  const [undoDeletedItem, setUndoDeletedItem] = useState<ProductItem | null>(null);
  const undoTimerRef = useRef<number | null>(null);

  const safeRun = async (fn: () => Promise<void>, fallbackMsg: string) => {
    try {
      await fn();
    } catch (err) {
      onError(err instanceof Error ? err.message : fallbackMsg);
    }
  };

  const handleAddSampleStock = () => safeRun(async () => {
    if (addingSampleStock) return;
    setAddingSampleStock(true);
    try {
      const summary = await fb.seedSampleStock();
      setSampleStockResult(summary);
      notify(`Sample stock: ${summary.addedCount} added, ${summary.skippedCount} skipped, ${summary.failedCount} failed`);
    } finally { setAddingSampleStock(false); }
  }, 'Could not add sample stock.');

  const handleDelete = (item: ProductItem) =>
    safeRun(async () => {
      const snap = await fb.deleteProduct(item.id, false);
      setConfirmDeleteId(null);
      setSelectedIds((prev) => prev.filter((id) => id !== item.id));
      if (!snap) return notify(`Removed "${item.name}".`);
      setUndoDeletedItem(snap);
      if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = window.setTimeout(() => {
        setUndoDeletedItem((cur) => {
          if (cur?.id === snap.id && cur.images?.length) void fb.cleanupDeletedProductImages(cur.images);
          return null;
        });
      }, 10000);
    }, 'Could not delete variety.');

  const handleUndoDelete = () =>
    safeRun(async () => {
      if (!undoDeletedItem) return;
      if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
      const restoreTarget = undoDeletedItem;
      await fb.restoreProduct(restoreTarget);
      setUndoDeletedItem(null);
      notify(`Restored "${restoreTarget.name}".`);
    }, 'Could not restore deleted variety.');

  return {
    selectedIds, setSelectedIds, confirmDeleteId, setConfirmDeleteId, confirmBulkDelete, setConfirmBulkDelete,
    seeding, addingSampleStock, sampleStockResult, setSampleStockResult, undoDeletedItem, safeRun,
    handleSeed: () => safeRun(async () => {
      setSeeding(true);
      try { const added = await fb.seedDefaultProducts(); notify(added > 0 ? `Synced ${added} demo ${added === 1 ? 'variety' : 'varieties'} to Firestore` : 'All demo varieties are already in Firestore'); } finally { setSeeding(false); }
    }, 'Could not sync demo varieties.'),
    handleAddSampleStock,
    handleSaveProduct: async (item: ProductItem, isNew: boolean) => { await fb.saveProduct(item, isNew); notify(isNew ? `Added "${item.name}" to live store.` : `Updated "${item.name}".`); },
    handleQuickStock: (item: ProductItem, nextStatus: StockStatus) => safeRun(async () => { await fb.quickUpdateStockStatus(item.id, nextStatus, true); notify(`Updated "${item.name}" to ${nextStatus.replace('_', ' ')}.`); }, 'Could not update stock status.'),
    handleQuickQty: (item: ProductItem, raw: string) => safeRun(async () => {
      const next = raw.trim() === '' ? null : Math.max(0, Math.round(Number(raw) || 0));
      if (next === (item.quantity ?? null)) return;
      await fb.quickUpdateQuantity(item.id, next);
      notify(next === null ? `Cleared quantity for "${item.name}".` : `Set "${item.name}" quantity to ${next}.`);
    }, 'Could not update quantity.'),
    handleDuplicate: (item: ProductItem) => safeRun(async () => notify(`Created hidden draft "${(await fb.duplicateProduct(item)).name}".`), 'Could not duplicate variety.'),
    handleDelete,
    handleUndoDelete,
    handleBulkAction: (action: 'delete' | 'hide' | 'show' | 'out_of_stock' | 'in_stock') => safeRun(async () => {
      if (selectedIds.length === 0) return;
      const n = selectedIds.length;
      await fb.bulkActionProducts(selectedIds, action);
      setSelectedIds([]);
      setConfirmBulkDelete(false);
      notify(`Applied "${action.replace('_', ' ')}" to ${n} ${n === 1 ? 'variety' : 'varieties'}.`);
    }, 'Bulk update failed.'),
  };
}

const AdminSecondaryTab: React.FC<{ activeTab: AdminTab }> = ({ activeTab }) => {
  switch (activeTab) {
    case 'settings': return <AdminSettingsTab />;
    case 'activity': return <AdminActivityTab />;
    case 'team': return <AdminTeamTab />;
    default: return null;
  }
};

const AdminPageContent: React.FC<AdminPageProps> = ({ onBackToStore }) => {
  const fb = useAdminFirebase();
  const [activeTab, setActiveTab] = useState<AdminTab>('catalog');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [stockFilter, setStockFilter] = useState('all');
  const [visibilityFilter, setVisibilityFilter] = useState<'all' | 'visible' | 'hidden'>('all');
  const [editingProduct, setEditingProduct] = useState<ProductItem | null>(null);
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);

  const notify = (msg: string) => {
    setActionError(null);
    setStatusFeedback(msg);
    if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = window.setTimeout(() => setStatusFeedback(null), 3200);
  };
  const actions = useAdminCatalogActions(notify, setActionError);
  const stats = useMemo(() => computeInventoryStats(fb.allProductsAdmin), [fb.allProductsAdmin]);
  const orderedAllIds = useMemo(() => [...fb.allProductsAdmin].sort((a, b) => (a.featuredRank || 999) - (b.featuredRank || 999)).map((p) => p.id), [fb.allProductsAdmin]);
  const isFiltered = search.trim() !== '' || categoryFilter !== 'all' || stockFilter !== 'all' || visibilityFilter !== 'all';
  const filteredProducts = useMemo(() => filterAndSortCatalog(fb.allProductsAdmin, search, categoryFilter, stockFilter, visibilityFilter), [fb.allProductsAdmin, search, categoryFilter, stockFilter, visibilityFilter]);
  const missingDemoCount = useMemo(() => {
    const slugs = new Set(fb.allProductsAdmin.map((p) => sanitizeSlug(p.slug || p.id)));
    const names = new Set(fb.allProductsAdmin.map((p) => p.name.trim().toLowerCase()));
    return DEFAULT_PRODUCTS.filter((d) => !slugs.has(sanitizeSlug(d.slug || d.id)) && !names.has(d.name.trim().toLowerCase())).length;
  }, [fb.allProductsAdmin]);
  const allVisibleSelected = filteredProducts.length > 0 && filteredProducts.every((p) => actions.selectedIds.includes(p.id));

  if (!fb.authReady) return <AdminLoadingGate />;
  if (!fb.user) return <AdminSignedOutGate authError={fb.authError} onSignIn={fb.signInWithGoogle} onBackToStore={onBackToStore} />;
  if (!fb.isAdmin) return <AdminUnauthorizedGate email={fb.user.email} uid={fb.user.uid} onSignOut={fb.signOutAdmin} onBackToStore={onBackToStore} />;

  return (
    <div className="min-h-screen bg-[#0A1412] text-[#F4EFE6]">
      <AdminHeaderBar userRole={fb.userRole} userEmail={fb.user.email} lastStockUpdatedAt={fb.lastStockUpdatedAt} onBackToStore={onBackToStore} onSignOut={() => void fb.signOutAdmin()} />
      <main className="site-container py-8 space-y-6">
        <AdminStatusBanners idleWarningSeconds={fb.idleWarningSeconds} undoDeletedItem={actions.undoDeletedItem} statusFeedback={statusFeedback} errorFeedback={actionError || fb.productsError} onStaySignedIn={fb.resetAdminIdleTimer} onUndoDelete={() => void actions.handleUndoDelete()} />
        <AdminStatsStrip stats={stats} />
        <AdminTabStrip activeTab={activeTab} isBootstrappedAdmin={fb.isBootstrappedAdmin} onSelect={setActiveTab} />
        {activeTab === 'catalog' ? (
          <AdminCatalogTab
            filteredProducts={filteredProducts} isFiltered={isFiltered} isOwner={fb.isBootstrappedAdmin}
            catalogInitialized={fb.catalogInitialized} productsFromCloud={fb.productsFromCloud} missingDemoCount={missingDemoCount}
            seeding={actions.seeding} addingSampleStock={actions.addingSampleStock} sampleStockResult={actions.sampleStockResult}
            search={search} categoryFilter={categoryFilter} stockFilter={stockFilter} visibilityFilter={visibilityFilter}
            selectedIds={actions.selectedIds} allVisibleSelected={allVisibleSelected} confirmDeleteId={actions.confirmDeleteId} confirmBulkDelete={actions.confirmBulkDelete}
            onSearchChange={setSearch} onCategoryChange={setCategoryFilter} onStockFilterChange={setStockFilter} onVisibilityChange={setVisibilityFilter}
            onSeed={() => void actions.handleSeed()} onAddSampleStock={() => void actions.handleAddSampleStock()} onDismissSampleResult={() => actions.setSampleStockResult(null)}
            onAddNew={() => { setIsCreatingNew(true); setEditingProduct({ ...EMPTY_NEW_PRODUCT, featuredRank: fb.allProductsAdmin.length + 1, addedOrder: Date.now() }); }}
            onToggleSelectAll={() => actions.setSelectedIds(allVisibleSelected ? actions.selectedIds.filter((id) => !filteredProducts.some((p) => p.id === id)) : Array.from(new Set([...actions.selectedIds, ...filteredProducts.map((p) => p.id)])))}
            onToggleSelect={(id) => actions.setSelectedIds((prev) => (prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]))}
            onBulkAction={(a) => void actions.handleBulkAction(a)} onConfirmBulkDeleteChange={actions.setConfirmBulkDelete}
            onQuickQty={(item, raw) => void actions.handleQuickQty(item, raw)} onQuickStock={(item, s) => void actions.handleQuickStock(item, s)}
            onToggleFeatured={(id, v) => void actions.safeRun(() => fb.toggleProductFeatured(id, v), 'Could not update featured status.')}
            onToggleVisibility={(id, v) => void actions.safeRun(() => fb.toggleProductVisibility(id, v), 'Could not update product visibility.')}
            onMoveOrder={(id, d) => void actions.safeRun(() => fb.moveProductOrder(id, d, orderedAllIds), 'Could not reorder product.')}
            onDuplicate={(item) => void actions.handleDuplicate(item)}
            onEdit={(item) => { setIsCreatingNew(false); setEditingProduct(item); }} onAskDelete={actions.setConfirmDeleteId} onConfirmDelete={(item) => void actions.handleDelete(item)}
          />
        ) : (
          <AdminSecondaryTab activeTab={activeTab} />
        )}
      </main>
      <AdminProductModal product={editingProduct} isNew={isCreatingNew} onClose={() => setEditingProduct(null)} onSave={actions.handleSaveProduct} />
    </div>
  );
};

export const AdminPage: React.FC<AdminPageProps> = (props) => (
  <AdminFirebaseProvider><AdminPageContent {...props} /></AdminFirebaseProvider>
);
