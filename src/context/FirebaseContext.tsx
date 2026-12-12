import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { getLazyLiteDb, isLiteFirebaseConfigured } from '../firebaseLite';
import {
  DEFAULT_PRODUCTS,
  DEFAULT_SITE_SETTINGS,
  formatRelativeTime,
  LiveSiteSettings,
  normalizeWhatsAppDigits,
  parseProductDoc,
  parseSettingsDoc,
  PRODUCTS_CACHE_KEY,
  PRODUCTS_QUERY_LIMIT,
  readJsonCache,
  sanitizeCachedProducts,
  SETTINGS_CACHE_KEY,
  writeJsonCache,
} from '../utils/catalogData';
import type { ProductItem } from '../types';

export { formatRelativeTime, normalizeWhatsAppDigits, DEFAULT_SITE_SETTINGS };
export type { LiveSiteSettings };

const LITE_REFRESH_MIN_INTERVAL_MS = 60_000;

interface PublicFirebaseContextValue {
  products: ProductItem[];
  productsLoading: boolean;
  hasLiveCloudCatalog: boolean;
  isOfflineFallback: boolean;
  isBrowserOffline: boolean;
  catalogRefreshFailed: boolean;
  retryCatalogRefresh: () => void;
  setStoreInView: (inView: boolean) => void;
  lastStockUpdatedAt: number | null;
  liveSettings: LiveSiteSettings;
}

const FirebaseContext = createContext<PublicFirebaseContextValue | null>(null);

async function getLiteFirestoreKit() {
  const [db, fs] = await Promise.all([getLazyLiteDb(), import('firebase/firestore/lite')]);
  return { db, ...fs };
}

async function fetchPublicSnapshot() {
  const { db, collection, doc, getDoc, getDocs, limit, query, where } = await getLiteFirestoreKit();
  const [prodSnap, setSnap] = await Promise.allSettled([
    getDocs(query(collection(db, 'products'), where('visible', '==', true), limit(PRODUCTS_QUERY_LIMIT))),
    getDoc(doc(db, 'siteSettings', 'main')),
  ]);
  const settings = setSnap.status === 'fulfilled' && setSnap.value.exists()
    ? parseSettingsDoc(setSnap.value.data() as Record<string, unknown>)
    : null;
  const productsFailed = prodSnap.status === 'rejected';
  const products = !productsFailed
    ? prodSnap.value.docs.map((d) => parseProductDoc(d, true)).filter((p): p is ProductItem => p !== null)
    : null;

  return { products, settings, productsFailed };
}

function useOnlineSyncEffect(isAdminRoute: boolean, refresh: () => Promise<void>, setIsBrowserOffline: (offline: boolean) => void) {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onOffline = () => setIsBrowserOffline(true);
    const onOnline = () => {
      setIsBrowserOffline(false);
      if (!isAdminRoute) void refresh();
    };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, [isAdminRoute, refresh, setIsBrowserOffline]);
}

function useLiteCatalogSync(isAdminRoute: boolean, storeInView: boolean) {
  const initialProducts = useMemo(() => sanitizeCachedProducts(readJsonCache<unknown>(PRODUCTS_CACHE_KEY)), []);
  const initialSettings = useMemo(() => {
    const cached = readJsonCache<Record<string, unknown>>(SETTINGS_CACHE_KEY);
    return cached && typeof cached === 'object' ? parseSettingsDoc(cached) : null;
  }, []);

  const [cloudProducts, setCloudProducts] = useState<ProductItem[] | null>(initialProducts);
  const [productsLoading, setProductsLoading] = useState(!initialProducts && isLiteFirebaseConfigured);
  const [isBrowserOffline, setIsBrowserOffline] = useState(() => typeof navigator !== 'undefined' && navigator.onLine === false);
  const [catalogRefreshFailed, setCatalogRefreshFailed] = useState(false);
  const [cloudSettings, setCloudSettings] = useState<LiveSiteSettings | null>(initialSettings);
  const lastFetchRef = useRef(0);
  const inFlightRef = useRef(false);

  const refresh = useCallback(async () => {
    if (!isLiteFirebaseConfigured || inFlightRef.current) {
      if (!isLiteFirebaseConfigured) setProductsLoading(false);
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setIsBrowserOffline(true);
      setProductsLoading(false);
      return;
    }
    inFlightRef.current = true;
    lastFetchRef.current = Date.now();
    try {
      const snap = await fetchPublicSnapshot();
      if (snap.settings) {
        setCloudSettings(snap.settings);
        writeJsonCache(SETTINGS_CACHE_KEY, snap.settings);
      }
      if (snap.productsFailed) {
        setCatalogRefreshFailed(true);
      } else if (snap.products) {
        setCloudProducts(snap.products);
        writeJsonCache(PRODUCTS_CACHE_KEY, snap.products);
        setCatalogRefreshFailed(false);
      }
      setIsBrowserOffline(false);
    } catch {
      const offlineNow = typeof navigator !== 'undefined' && navigator.onLine === false;
      setIsBrowserOffline(offlineNow);
      if (!offlineNow) setCatalogRefreshFailed(true);
    } finally {
      setProductsLoading(false);
      inFlightRef.current = false;
    }
  }, []);

  useOnlineSyncEffect(isAdminRoute, refresh, setIsBrowserOffline);

  useEffect(() => {
    if (isAdminRoute || !isLiteFirebaseConfigured) return;
    const rafId = window.requestAnimationFrame(() => void refresh());
    return () => window.cancelAnimationFrame(rafId);
  }, [isAdminRoute, refresh]);

  useEffect(() => {
    if (!isAdminRoute && isLiteFirebaseConfigured && storeInView && Date.now() - lastFetchRef.current >= LITE_REFRESH_MIN_INTERVAL_MS) {
      void refresh();
    }
  }, [isAdminRoute, storeInView, refresh]);

  const retryCatalogRefresh = useCallback(() => {
    setCatalogRefreshFailed(false);
    void refresh();
  }, [refresh]);

  return { cloudProducts, cloudSettings, productsLoading, isBrowserOffline, catalogRefreshFailed, retryCatalogRefresh };
}

export const FirebaseProvider: React.FC<{ children: React.ReactNode; isAdminRoute?: boolean }> = ({
  children,
  isAdminRoute = false,
}) => {
  const [storeInView, setStoreInViewState] = useState(false);
  const sync = useLiteCatalogSync(isAdminRoute, storeInView);
  const setStoreInView = useCallback((v: boolean) => setStoreInViewState((p) => (p === v ? p : v)), []);

  const isOfflineFallback = sync.isBrowserOffline || sync.catalogRefreshFailed;

  const isCloudCatalogInitialized = Boolean(
    !isOfflineFallback && sync.cloudSettings?.catalogInitialized && sync.cloudProducts !== null,
  );

  const hasLiveCloudCatalog = Boolean(
    !isOfflineFallback && (isCloudCatalogInitialized || (sync.cloudProducts && sync.cloudProducts.length > 0)),
  );

  const products = useMemo(() => {
    const source = isCloudCatalogInitialized
      ? (sync.cloudProducts ?? [])
      : sync.cloudProducts && sync.cloudProducts.length > 0
        ? sync.cloudProducts
        : DEFAULT_PRODUCTS;
    return source.filter((p) => p.visible !== false);
  }, [isCloudCatalogInitialized, sync.cloudProducts]);

  const liveSettings = sync.cloudSettings ?? DEFAULT_SITE_SETTINGS;
  const lastStockUpdatedAt = useMemo(
    () => products.reduce<number | null>((max, p) => (typeof p.updatedAt === 'number' && (!max || p.updatedAt > max) ? p.updatedAt : max), null),
    [products],
  );

  const value = useMemo<PublicFirebaseContextValue>(
    () => ({
      products,
      productsLoading: sync.productsLoading,
      hasLiveCloudCatalog,
      isOfflineFallback,
      isBrowserOffline: sync.isBrowserOffline,
      catalogRefreshFailed: sync.catalogRefreshFailed,
      retryCatalogRefresh: sync.retryCatalogRefresh,
      setStoreInView,
      lastStockUpdatedAt,
      liveSettings,
    }),
    [
      products,
      sync.productsLoading,
      hasLiveCloudCatalog,
      isOfflineFallback,
      sync.isBrowserOffline,
      sync.catalogRefreshFailed,
      sync.retryCatalogRefresh,
      setStoreInView,
      lastStockUpdatedAt,
      liveSettings,
    ],
  );

  return <FirebaseContext.Provider value={value}>{children}</FirebaseContext.Provider>;
};

export function useFirebase(): PublicFirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) throw new Error('useFirebase must be used inside FirebaseProvider');
  return ctx;
}
