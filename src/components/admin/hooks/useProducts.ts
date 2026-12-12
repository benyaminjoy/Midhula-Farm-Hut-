import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { StockStatus } from '../../../config/siteConfig';
import {
  getFriendlyFirebaseError,
  getLazyStorage,
  handleFirestoreError,
  OperationType,
  validateFirestoreConnection,
} from '../../../firebase';
import type { ActivityAction, LiveSiteSettings, ProductItem } from '../../../types';
import {
  clampString,
  DEFAULT_PRODUCTS,
  DEFAULT_SITE_SETTINGS,
  deriveSmartStockStatus,
  makeShortActorId,
  parseProductDoc,
  PRODUCTS_CACHE_KEY,
  PRODUCTS_QUERY_LIMIT,
  readJsonCache,
  sanitizeCachedProducts,
  sanitizeSlug,
  writeJsonCache,
} from '../../../utils/catalogData';
import {
  buildPrivateProductWriteData,
  buildPublicProductWriteData,
  buildSiteSettingsWriteData,
  compressImageFile,
  getAdminFirestoreKit,
  isManagedStorageUrl,
} from './adminKit';
import {
  ExistingVarietyRef,
  SampleStockSummary,
  seedSampleStockRows,
} from '../sampleStock';

type ActivityLogger = (entry: {
  productId: string;
  productName: string;
  action: ActivityAction;
  details: string;
}) => Promise<void>;

interface ProductPrivateFields {
  quantity?: number | null;
  manualStockOverride?: boolean;
}

async function removeManagedImages(images: string[]): Promise<void> {
  const managed = images.filter(isManagedStorageUrl);
  if (managed.length === 0) return;
  try {
    const [storage, { deleteObject, ref }] = await Promise.all([
      getLazyStorage(),
      import('firebase/storage'),
    ]);
    for (const url of managed) {
      await deleteObject(ref(storage, url)).catch(() => undefined);
    }
  } catch {
    // Storage unavailable
  }
}

type ProductOpDeps = {
  actorId: string;
  cloudProductsRef: React.MutableRefObject<ProductItem[] | null>;
  cloudSettingsRef: React.MutableRefObject<LiveSiteSettings | null>;
  logActivity: ActivityLogger;
  ensureCatalogReady: () => Promise<void>;
};

async function runSeedDefaultProducts(
  actorId: string,
  cloudSettingsRef: React.MutableRefObject<LiveSiteSettings | null>,
  logActivity: ActivityLogger
): Promise<number> {
  const kit = await getAdminFirestoreKit();
  let existingIds = new Set<string>();
  let existingNames = new Set<string>();
  try {
    const existingSnap = await kit.getDocs(kit.query(kit.collection(kit.db, 'products'), kit.limit(PRODUCTS_QUERY_LIMIT)));
    existingIds = new Set(
      existingSnap.docs.flatMap((d) => {
        const data = d.data() as Record<string, unknown>;
        const slug = typeof data.slug === 'string' && data.slug.trim() ? sanitizeSlug(data.slug) : '';
        return slug ? [d.id.toLowerCase(), slug] : [d.id.toLowerCase()];
      })
    );
    existingNames = new Set(
      existingSnap.docs
        .map((d) => String((d.data() as Record<string, unknown>).name || '').trim().toLowerCase())
        .filter(Boolean)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'products');
  }

  const toCreate = DEFAULT_PRODUCTS.filter((item) => {
    const slug = sanitizeSlug(item.slug || item.id);
    const nameKey = item.name.trim().toLowerCase();
    return !existingIds.has(slug) && !existingNames.has(nameKey);
  });
  const batch = kit.writeBatch(kit.db);
  toCreate.forEach((item, idx) => {
    const slug = sanitizeSlug(item.slug || item.id);
    const enriched = { ...item, featuredRank: Number(item.featuredRank) || idx + 1, addedOrder: Number(item.addedOrder) || idx + 1 };
    batch.set(kit.doc(kit.db, 'products', slug), {
      ...buildPublicProductWriteData(enriched, actorId),
      createdAt: kit.serverTimestamp(),
      updatedAt: kit.serverTimestamp(),
    });
    batch.set(kit.doc(kit.db, 'productPrivate', slug), {
      ...buildPrivateProductWriteData(enriched, actorId),
      updatedAt: kit.serverTimestamp(),
    });
  });
  if (!cloudSettingsRef.current?.catalogInitialized) {
    const baseSettings = cloudSettingsRef.current ?? DEFAULT_SITE_SETTINGS;
    batch.set(kit.doc(kit.db, 'siteSettings', 'main'), {
      ...buildSiteSettingsWriteData(baseSettings, true),
      updatedAt: kit.serverTimestamp(),
    });
  }
  if (toCreate.length === 0 && cloudSettingsRef.current?.catalogInitialized) {
    return 0;
  }
  try {
    await batch.commit();
    if (toCreate.length > 0) {
      void logActivity({ productId: 'catalog', productName: 'Demo Catalog', action: 'catalog_seeded', details: `Loaded ${toCreate.length} demo varieties into Firestore` });
    }
    return toCreate.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'products');
  }
}

async function runSaveProduct(
  deps: ProductOpDeps,
  product: ProductItem,
  isNew: boolean,
  options?: { skipDefaultSeed?: boolean }
) {
  if (!options?.skipDefaultSeed) {
    await deps.ensureCatalogReady();
  }
  const kit = await getAdminFirestoreKit();
  const productId = isNew ? sanitizeSlug(product.slug || product.name) : product.id;
  const publicPayload = buildPublicProductWriteData(product, deps.actorId);
  const privatePayload = buildPrivateProductWriteData(product, deps.actorId);
  if (publicPayload.name.length < 2) throw new Error('Product name must be at least 2 characters');
  if (isNew && (await kit.getDoc(kit.doc(kit.db, 'products', productId))).exists()) {
    throw new Error('An item with this URL slug already exists. Use a different name or slug.');
  }
  try {
    const batch = kit.writeBatch(kit.db);
    const pubRef = kit.doc(kit.db, 'products', productId);
    const privRef = kit.doc(kit.db, 'productPrivate', productId);
    if (isNew) {
      batch.set(pubRef, { ...publicPayload, createdAt: kit.serverTimestamp(), updatedAt: kit.serverTimestamp() });
    } else {
      batch.update(pubRef, { ...publicPayload, updatedAt: kit.serverTimestamp() });
    }
    batch.set(privRef, { ...privatePayload, updatedAt: kit.serverTimestamp() }, { merge: true });
    await batch.commit();
    void deps.logActivity({ productId, productName: publicPayload.name, action: isNew ? 'created' : 'updated', details: `${isNew ? 'Added' : 'Updated'} variety (${publicPayload.stockStatus.replace('_', ' ')})` });
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, `products/${productId}`);
  }
}

async function fetchLiveProductRefs(): Promise<ExistingVarietyRef[]> {
  const kit = await getAdminFirestoreKit();
  try {
    const snap = await kit.getDocs(kit.query(kit.collection(kit.db, 'products'), kit.limit(PRODUCTS_QUERY_LIMIT)));
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        slug: typeof data.slug === 'string' && data.slug.trim() ? data.slug : d.id,
        name: typeof data.name === 'string' ? data.name : '',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'products');
  }
}

async function ensureCatalogInitializedFlag(
  cloudSettingsRef: React.MutableRefObject<LiveSiteSettings | null>
): Promise<void> {
  if (cloudSettingsRef.current?.catalogInitialized) return;
  try {
    const kit = await getAdminFirestoreKit();
    await kit.setDoc(kit.doc(kit.db, 'siteSettings', 'main'), {
      ...buildSiteSettingsWriteData(cloudSettingsRef.current ?? DEFAULT_SITE_SETTINGS, true),
      updatedAt: kit.serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'siteSettings/main');
  }
}

async function runSeedSampleStock(
  deps: ProductOpDeps,
  isOwner: boolean
): Promise<SampleStockSummary> {
  const summary = await seedSampleStockRows({
    isOwner,
    fetchExistingProducts: fetchLiveProductRefs,
    saveDraftProduct: (draft) => runSaveProduct(deps, draft, true, { skipDefaultSeed: true }),
    markCatalogInitialized: () => ensureCatalogInitializedFlag(deps.cloudSettingsRef),
  });
  if (summary.addedCount > 0) {
    void deps.logActivity({
      productId: 'sample-stock',
      productName: 'Sample Stock Drafts',
      action: 'catalog_seeded',
      details: `Sample stock: ${summary.addedCount} added, ${summary.skippedCount} skipped, ${summary.failedCount} failed`,
    });
  }
  return summary;
}

async function runPatchProduct(
  deps: ProductOpDeps,
  productId: string,
  publicFields: Record<string, unknown>,
  privateFields: Record<string, unknown> | null,
  action: ActivityAction,
  details: string
) {
  await deps.ensureCatalogReady();
  const itemName = deps.cloudProductsRef.current?.find((p) => p.id === productId)?.name || productId;
  const shortActor = makeShortActorId(deps.actorId);
  try {
    const kit = await getAdminFirestoreKit();
    const batch = kit.writeBatch(kit.db);
    batch.update(kit.doc(kit.db, 'products', productId), {
      ...publicFields,
      updatedBy: shortActor,
      updatedAt: kit.serverTimestamp(),
    });
    if (privateFields) {
      batch.set(
        kit.doc(kit.db, 'productPrivate', productId),
        { ...privateFields, updatedByUid: shortActor, updatedAt: kit.serverTimestamp() },
        { merge: true }
      );
    }
    await batch.commit();
    void deps.logActivity({ productId, productName: itemName, action, details });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `products/${productId}`);
  }
}

async function runMoveOrder(deps: ProductOpDeps, productId: string, direction: 'up' | 'down', orderedIds: string[]) {
  await deps.ensureCatalogReady();
  const idx = orderedIds.indexOf(productId);
  const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (idx === -1 || swapIdx < 0 || swapIdx >= orderedIds.length) return;
  const nextIds = [...orderedIds];
  [nextIds[idx], nextIds[swapIdx]] = [nextIds[swapIdx], nextIds[idx]];
  const kit = await getAdminFirestoreKit();
  const shortActor = makeShortActorId(deps.actorId);
  const batch = kit.writeBatch(kit.db);
  nextIds.forEach((id, rankIdx) => batch.update(kit.doc(kit.db, 'products', id), { featuredRank: rankIdx + 1, updatedBy: shortActor, updatedAt: kit.serverTimestamp() }));
  try {
    await batch.commit();
    const movedName = deps.cloudProductsRef.current?.find((p) => p.id === productId)?.name || productId;
    void deps.logActivity({ productId, productName: movedName, action: 'reordered', details: `Moved ${direction} to position #${swapIdx + 1}` });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'products');
  }
}

async function runBulkAction(
  deps: ProductOpDeps,
  productIds: string[],
  action: 'delete' | 'hide' | 'show' | 'out_of_stock' | 'in_stock'
) {
  if (productIds.length === 0) return;
  await deps.ensureCatalogReady();
  const kit = await getAdminFirestoreKit();
  const shortActor = makeShortActorId(deps.actorId);
  const batch = kit.writeBatch(kit.db);
  const imagesToCleanup: string[] = [];
  productIds.forEach((id) => {
    const pubRef = kit.doc(kit.db, 'products', id);
    const privRef = kit.doc(kit.db, 'productPrivate', id);
    if (action === 'delete') {
      const item = deps.cloudProductsRef.current?.find((p) => p.id === id);
      if (item?.images) imagesToCleanup.push(...item.images);
      batch.delete(pubRef);
      batch.delete(privRef);
    } else if (action === 'hide' || action === 'show') {
      batch.update(pubRef, { visible: action === 'show', updatedBy: shortActor, updatedAt: kit.serverTimestamp() });
    } else {
      batch.update(pubRef, { stockStatus: action, updatedBy: shortActor, updatedAt: kit.serverTimestamp() });
      batch.set(privRef, { manualStockOverride: true, updatedByUid: shortActor, updatedAt: kit.serverTimestamp() }, { merge: true });
    }
  });
  try {
    await batch.commit();
    if (action === 'delete' && imagesToCleanup.length > 0) void removeManagedImages(imagesToCleanup);
    void deps.logActivity({ productId: 'bulk', productName: `${productIds.length} varieties`, action: action === 'delete' ? 'deleted' : 'updated', details: `Bulk action: ${action.replace('_', ' ')} on ${productIds.length} items` });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'products');
  }
}

async function runUploadProductImage(slug: string, file: File, onProgress?: (pct: number) => void): Promise<string> {
  const cleanSlug = sanitizeSlug(slug || 'fish');
  const [{ blob, ext, contentType }, storageInstance, storageMod] = await Promise.all([compressImageFile(file), getLazyStorage(), import('firebase/storage')]);
  const fileRef = storageMod.ref(storageInstance, `products/public/${cleanSlug}/${Date.now()}-${Math.random().toString(36).slice(2, 6)}.${ext}`);
  return new Promise((resolve, reject) => {
    const task = storageMod.uploadBytesResumable(fileRef, blob, { contentType });
    task.on('state_changed', (s) => { if (s.totalBytes > 0) onProgress?.(Math.round((s.bytesTransferred / s.totalBytes) * 100)); }, (err) => reject(new Error(getFriendlyFirebaseError(err))), async () => {
      try { resolve(await storageMod.getDownloadURL(task.snapshot.ref)); } catch (err) { reject(new Error(getFriendlyFirebaseError(err))); }
    });
  });
}

function mergePrivateProducts(
  publicItems: ProductItem[],
  privateMap: Map<string, ProductPrivateFields>
): ProductItem[] {
  return publicItems.map((item) => {
    const priv = privateMap.get(item.id);
    if (!priv) return item;
    return {
      ...item,
      quantity: priv.quantity !== undefined ? priv.quantity : item.quantity,
      manualStockOverride: priv.manualStockOverride ?? item.manualStockOverride ?? false,
    };
  });
}

function useProductsSubscription(
  enabled: boolean,
  cloudProductsRef: React.MutableRefObject<ProductItem[] | null>,
  setCloudProducts: React.Dispatch<React.SetStateAction<ProductItem[] | null>>,
  setProductsError: React.Dispatch<React.SetStateAction<string | null>>
) {
  useEffect(() => {
    if (!enabled) {
      setProductsError(null);
      return;
    }
    let cancelled = false;
    let unsubPublic: (() => void) | null = null;
    let unsubPrivate: (() => void) | null = null;
    let latestPublic: ProductItem[] | null = null;
    const privateMap = new Map<string, ProductPrivateFields>();

    const commit = () => {
      if (cancelled || latestPublic === null) return;
      const merged = mergePrivateProducts(latestPublic, privateMap);
      cloudProductsRef.current = merged;
      setCloudProducts(merged);
      setProductsError(null);
      writeJsonCache(PRODUCTS_CACHE_KEY, latestPublic.filter((p) => p.visible !== false));
    };

    void getAdminFirestoreKit()
      .then((kit) => {
        if (cancelled) return;
        void validateFirestoreConnection(kit.db);
        const pubQ = kit.query(kit.collection(kit.db, 'products'), kit.limit(PRODUCTS_QUERY_LIMIT));
        const privQ = kit.query(kit.collection(kit.db, 'productPrivate'), kit.limit(PRODUCTS_QUERY_LIMIT));

        unsubPublic = kit.onSnapshot(
          pubQ,
          (snap) => {
            latestPublic = snap.empty ? [] : snap.docs.map((d) => parseProductDoc(d, false)).filter((p): p is ProductItem => p !== null);
            commit();
          },
          (error) => {
            console.error('Products snapshot listener error:', error);
            if (!cancelled) setProductsError(getFriendlyFirebaseError(error));
          }
        );

        unsubPrivate = kit.onSnapshot(
          privQ,
          (snap) => {
            privateMap.clear();
            snap.docs.forEach((d) => {
              const data = d.data() as Record<string, unknown>;
              privateMap.set(d.id, {
                quantity: typeof data.quantity === 'number' && Number.isFinite(data.quantity) ? Math.round(data.quantity) : null,
                manualStockOverride: data.manualStockOverride === true,
              });
            });
            commit();
          },
          () => {
            // Optional private docs may not exist yet for legacy items
          }
        );
      })
      .catch((error) => {
        console.error('Products listener init error:', error);
        if (!cancelled) setProductsError(getFriendlyFirebaseError(error));
      });
    return () => {
      cancelled = true;
      unsubPublic?.();
      unsubPrivate?.();
    };
  }, [enabled, cloudProductsRef, setCloudProducts, setProductsError]);
}

function useProductMutations(deps: ProductOpDeps) {
  const saveProduct = useCallback((product: ProductItem, isNew: boolean) => runSaveProduct(deps, product, isNew), [deps]);

  const restoreProduct = useCallback(async (product: ProductItem) => {
    try {
      const kit = await getAdminFirestoreKit();
      const batch = kit.writeBatch(kit.db);
      const pubPayload = buildPublicProductWriteData(product, deps.actorId, { overrideWhatsapp: product.whatsappMessage || '' });
      const privPayload = buildPrivateProductWriteData(product, deps.actorId);
      batch.set(kit.doc(kit.db, 'products', product.id), { ...pubPayload, createdAt: kit.serverTimestamp(), updatedAt: kit.serverTimestamp() });
      batch.set(kit.doc(kit.db, 'productPrivate', product.id), { ...privPayload, updatedAt: kit.serverTimestamp() });
      await batch.commit();
      void deps.logActivity({ productId: product.id, productName: product.name, action: 'restored', details: 'Restored deleted variety via Undo' });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `products/${product.id}`);
    }
  }, [deps]);

  const duplicateProduct = useCallback(async (product: ProductItem): Promise<ProductItem> => {
    await deps.ensureCatalogReady();
    const copySlug = sanitizeSlug(`${product.slug}-copy-${Date.now().toString(36).slice(-4)}`);
    const copy: ProductItem = { ...product, id: copySlug, slug: copySlug, name: clampString(`${product.name} copy`, 120), visible: false, addedOrder: Date.now(), featuredRank: (product.featuredRank || 20) + 1 };
    await saveProduct(copy, true);
    void deps.logActivity({ productId: copySlug, productName: copy.name, action: 'duplicated', details: `Duplicated from "${product.name}" (Hidden draft)` });
    return copy;
  }, [deps, saveProduct]);

  const quickUpdateStockStatus = useCallback((productId: string, stockStatus: StockStatus, manualOverride = true) =>
    runPatchProduct(deps, productId, { stockStatus }, { manualStockOverride: manualOverride }, 'stock_changed', `Stock marked ${stockStatus.replace('_', ' ')}${manualOverride ? ' (manual)' : ''}`),
  [deps]);

  const quickUpdateQuantity = useCallback(async (productId: string, quantity: number | null) => {
    const existing = deps.cloudProductsRef.current?.find((p) => p.id === productId);
    const cleanQty = typeof quantity === 'number' && Number.isFinite(quantity) ? Math.max(0, Math.min(100000, Math.round(quantity))) : null;
    const status = existing ? deriveSmartStockStatus(cleanQty, existing.stockStatus, Boolean(existing.manualStockOverride)) : cleanQty === 0 ? 'out_of_stock' : cleanQty !== null && cleanQty <= 3 ? 'low_stock' : 'in_stock';
    const publicQty = existing?.showQuantity ? cleanQty : null;
    await runPatchProduct(deps, productId, { quantity: publicQty, stockStatus: status }, { quantity: cleanQty }, 'stock_changed', cleanQty === null ? 'Cleared stock quantity' : `Quantity set to ${cleanQty} (${status.replace('_', ' ')})`);
  }, [deps]);

  const toggleProductVisibility = useCallback((productId: string, visible: boolean) =>
    runPatchProduct(deps, productId, { visible }, null, 'visibility_changed', visible ? 'Made visible on website' : 'Hidden from website'), [deps]);

  const toggleProductFeatured = useCallback((productId: string, featured: boolean) =>
    runPatchProduct(deps, productId, { featured }, null, 'updated', featured ? 'Marked Featured on homepage' : 'Unmarked Featured'), [deps]);

  const moveProductOrder = useCallback((productId: string, direction: 'up' | 'down', orderedIds: string[]) => runMoveOrder(deps, productId, direction, orderedIds), [deps]);
  const bulkActionProducts = useCallback((productIds: string[], action: 'delete' | 'hide' | 'show' | 'out_of_stock' | 'in_stock') => runBulkAction(deps, productIds, action), [deps]);

  const deleteProduct = useCallback(async (productId: string, cleanupImages = false): Promise<ProductItem | null> => {
    await deps.ensureCatalogReady();
    const snapshot = deps.cloudProductsRef.current?.find((p) => p.id === productId) ?? null;
    try {
      const kit = await getAdminFirestoreKit();
      const batch = kit.writeBatch(kit.db);
      batch.delete(kit.doc(kit.db, 'products', productId));
      batch.delete(kit.doc(kit.db, 'productPrivate', productId));
      await batch.commit();
      if (cleanupImages && snapshot?.images?.length) void removeManagedImages(snapshot.images);
      void deps.logActivity({ productId, productName: snapshot?.name || productId, action: 'deleted', details: 'Removed variety from store' });
      return snapshot;
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `products/${productId}`);
    }
  }, [deps]);

  return { saveProduct, restoreProduct, duplicateProduct, quickUpdateStockStatus, quickUpdateQuantity, toggleProductVisibility, toggleProductFeatured, moveProductOrder, bulkActionProducts, deleteProduct };
}

export function useProducts(
  userUid: string | null | undefined,
  canReadAdminCatalog: boolean,
  catalogInitialized: boolean,
  cloudSettingsRef: React.MutableRefObject<LiveSiteSettings | null>,
  logActivity: ActivityLogger
) {
  const initialCached = useMemo(() => sanitizeCachedProducts(readJsonCache<unknown>(PRODUCTS_CACHE_KEY)), []);
  const [cloudProducts, setCloudProducts] = useState<ProductItem[] | null>(initialCached);
  const [productsError, setProductsError] = useState<string | null>(null);
  const cloudProductsRef = useRef<ProductItem[] | null>(initialCached);
  const sampleSeedInFlightRef = useRef<Promise<SampleStockSummary> | null>(null);
  const actorId = clampString(userUid || 'admin', 64);

  useProductsSubscription(canReadAdminCatalog, cloudProductsRef, setCloudProducts, setProductsError);

  const seedDefaultProducts = useCallback(async () => {
    const count = await runSeedDefaultProducts(actorId, cloudSettingsRef, logActivity);
    setProductsError(null);
    return count;
  }, [actorId, cloudSettingsRef, logActivity]);

  const ensureCatalogReady = useCallback(async () => {
    const initialized = Boolean(cloudSettingsRef.current?.catalogInitialized);
    const hasCloud = Boolean(cloudProductsRef.current && cloudProductsRef.current.length > 0);
    if (!initialized && !hasCloud) {
      await seedDefaultProducts();
    } else if (!initialized && hasCloud) {
      await ensureCatalogInitializedFlag(cloudSettingsRef);
    }
  }, [cloudSettingsRef, seedDefaultProducts]);

  const deps = useMemo<ProductOpDeps>(
    () => ({ actorId, cloudProductsRef, cloudSettingsRef, logActivity, ensureCatalogReady }),
    [actorId, cloudSettingsRef, logActivity, ensureCatalogReady]
  );
  const mutations = useProductMutations(deps);

  const seedSampleStock = useCallback(async (isOwner: boolean): Promise<SampleStockSummary> => {
    if (sampleSeedInFlightRef.current) return sampleSeedInFlightRef.current;
    const task = runSeedSampleStock(deps, isOwner).finally(() => {
      sampleSeedInFlightRef.current = null;
    });
    sampleSeedInFlightRef.current = task;
    const summary = await task;
    if (summary.failedCount === 0) setProductsError(null);
    return summary;
  }, [deps]);

  const allProductsAdmin = useMemo(() => {
    if (catalogInitialized) return cloudProducts ?? [];
    return cloudProducts && cloudProducts.length > 0 ? cloudProducts : DEFAULT_PRODUCTS;
  }, [catalogInitialized, cloudProducts]);

  const lastStockUpdatedAt = useMemo(
    () => allProductsAdmin.reduce<number | null>((max, p) => (typeof p.updatedAt === 'number' && (!max || p.updatedAt > max) ? p.updatedAt : max), null),
    [allProductsAdmin]
  );

  return {
    allProductsAdmin,
    productsFromCloud: Boolean(catalogInitialized || (cloudProducts && cloudProducts.length > 0)),
    productsError,
    lastStockUpdatedAt,
    ...mutations,
    cleanupDeletedProductImages: removeManagedImages,
    seedDefaultProducts,
    seedSampleStock,
    uploadProductImage: runUploadProductImage,
  };
}
