import React, { createContext, useContext, useMemo } from 'react';
import type { User } from 'firebase/auth';
import type { StockStatus } from '../../config/siteConfig';
import type {
  ActivityAction,
  ActivityRecord,
  AdminInviteRecord,
  AdminUserRecord,
  LiveSiteSettings,
  ProductItem,
} from '../../types';
import { useActivityLogger } from './hooks/useActivity';
import { useAdminAuth } from './hooks/useAdminAuth';
import { useProducts } from './hooks/useProducts';
import { useSettings } from './hooks/useSettings';
import type { SampleStockSummary } from './sampleStock';

export type {
  ActivityAction,
  ActivityRecord,
  AdminInviteRecord,
  AdminUserRecord,
  SampleStockSummary,
};

interface AdminFirebaseContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  isBootstrappedAdmin: boolean;
  userRole: 'Owner' | 'Staff' | 'Visitor';
  authError: string | null;
  idleWarningSeconds: number | null;
  resetAdminIdleTimer: () => void;
  signInWithGoogle: () => Promise<void>;
  signOutAdmin: () => Promise<void>;

  allProductsAdmin: ProductItem[];
  productsFromCloud: boolean;
  productsError: string | null;
  catalogInitialized: boolean;
  lastStockUpdatedAt: number | null;
  liveSettings: LiveSiteSettings;
  settingsFromCloud: boolean;

  saveProduct: (product: ProductItem, isNew: boolean) => Promise<void>;
  restoreProduct: (product: ProductItem) => Promise<void>;
  duplicateProduct: (product: ProductItem) => Promise<ProductItem>;
  quickUpdateStockStatus: (productId: string, stockStatus: StockStatus, manualOverride?: boolean) => Promise<void>;
  quickUpdateQuantity: (productId: string, quantity: number | null) => Promise<void>;
  toggleProductVisibility: (productId: string, visible: boolean) => Promise<void>;
  toggleProductFeatured: (productId: string, featured: boolean) => Promise<void>;
  moveProductOrder: (productId: string, direction: 'up' | 'down', orderedIds: string[]) => Promise<void>;
  bulkActionProducts: (productIds: string[], action: 'delete' | 'hide' | 'show' | 'out_of_stock' | 'in_stock') => Promise<void>;
  deleteProduct: (productId: string, cleanupImages?: boolean) => Promise<ProductItem | null>;
  cleanupDeletedProductImages: (images: string[]) => Promise<void>;
  seedDefaultProducts: () => Promise<number>;
  seedSampleStock: () => Promise<SampleStockSummary>;
  uploadProductImage: (slug: string, file: File, onProgress?: (pct: number) => void) => Promise<string>;
  saveSiteSettings: (settings: LiveSiteSettings) => Promise<void>;
}

const AdminFirebaseContext = createContext<AdminFirebaseContextValue | null>(null);

export const AdminFirebaseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const auth = useAdminAuth();
  const logActivity = useActivityLogger(auth.user?.email);
  const settings = useSettings(logActivity);
  const products = useProducts(
    auth.user?.uid,
    auth.authReady && auth.isAdmin,
    settings.catalogInitialized,
    settings.cloudSettingsRef,
    logActivity
  );

  const value = useMemo<AdminFirebaseContextValue>(
    () => ({
      ...auth,
      allProductsAdmin: products.allProductsAdmin,
      productsFromCloud: products.productsFromCloud,
      productsError: products.productsError,
      catalogInitialized: settings.catalogInitialized,
      lastStockUpdatedAt: products.lastStockUpdatedAt,
      liveSettings: settings.liveSettings,
      settingsFromCloud: settings.settingsFromCloud,
      saveProduct: products.saveProduct,
      restoreProduct: products.restoreProduct,
      duplicateProduct: products.duplicateProduct,
      quickUpdateStockStatus: products.quickUpdateStockStatus,
      quickUpdateQuantity: products.quickUpdateQuantity,
      toggleProductVisibility: products.toggleProductVisibility,
      toggleProductFeatured: products.toggleProductFeatured,
      moveProductOrder: products.moveProductOrder,
      bulkActionProducts: products.bulkActionProducts,
      deleteProduct: products.deleteProduct,
      cleanupDeletedProductImages: products.cleanupDeletedProductImages,
      seedDefaultProducts: products.seedDefaultProducts,
      seedSampleStock: () => products.seedSampleStock(auth.isBootstrappedAdmin),
      uploadProductImage: products.uploadProductImage,
      saveSiteSettings: settings.saveSiteSettings,
    }),
    [auth, products, settings]
  );

  return <AdminFirebaseContext.Provider value={value}>{children}</AdminFirebaseContext.Provider>;
};

export function useAdminFirebase(): AdminFirebaseContextValue {
  const ctx = useContext(AdminFirebaseContext);
  if (!ctx) throw new Error('useAdminFirebase must be used inside AdminFirebaseProvider');
  return ctx;
}
