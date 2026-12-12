import { CategoryId, siteConfig, StockStatus } from '../../../config/siteConfig';
import { getLazyDb } from '../../../firebase';
import type { LiveSiteSettings, ProductItem } from '../../../types';
import {
  clampString,
  makeShortActorId,
  sanitizeHttpsUrl,
  sanitizeSlug,
  VALID_CATEGORIES,
  VALID_STOCK_STATUSES,
} from '../../../utils/catalogData';

export async function getAdminFirestoreKit() {
  const [db, fs] = await Promise.all([getLazyDb(), import('firebase/firestore')]);
  return { db, ...fs };
}

export function isManagedStorageUrl(url: string): boolean {
  return (
    url.includes('firebasestorage.googleapis.com') || url.includes('storage.googleapis.com')
  );
}

function fitDimensions(width: number, height: number, maxEdge: number) {
  if (width <= maxEdge && height <= maxEdge) {
    return { width: Math.max(1, width), height: Math.max(1, height) };
  }
  return width >= height
    ? { width: maxEdge, height: Math.max(1, Math.round((height * maxEdge) / width)) }
    : { width: Math.max(1, Math.round((width * maxEdge) / height)), height: maxEdge };
}

function canvasToBestBlob(
  canvas: HTMLCanvasElement
): Promise<{ blob: Blob; ext: string; contentType: string }> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (webp) => {
        if (webp && webp.type === 'image/webp' && webp.size > 0) {
          resolve({ blob: webp, ext: 'webp', contentType: 'image/webp' });
          return;
        }
        canvas.toBlob(
          (jpeg) =>
            jpeg
              ? resolve({ blob: jpeg, ext: 'jpg', contentType: 'image/jpeg' })
              : reject(new Error('Failed to compress image')),
          'image/jpeg',
          0.82
        );
      },
      'image/webp',
      0.82
    );
  });
}

export async function compressImageFile(
  file: File
): Promise<{ blob: Blob; ext: string; contentType: string }> {
  if (file.size > 8 * 1024 * 1024) {
    throw new Error('Photo is larger than 8 MB — choose a smaller image');
  }
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Only JPG, PNG, and WebP images are supported');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read the selected image file'));
      el.src = objectUrl;
    });
    const size = fitDimensions(img.width, img.height, 1600);
    const canvas = document.createElement('canvas');
    canvas.width = size.width;
    canvas.height = size.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not process image in browser');
    ctx.drawImage(img, 0, 0, size.width, size.height);
    return await canvasToBestBlob(canvas);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function clampOptionalInt(value: unknown, min: number, max: number): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min) return null;
  return Math.min(max, Math.round(value));
}

function clampBoundInt(value: unknown, fallback: number, min: number, max: number): number {
  const num = Number(value) || fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function resolveWhatsappMessage(product: ProductItem, cleanName: string, override?: string): string {
  const fallback = `Hi ${siteConfig.business.name}, I'd like to ask about ${cleanName} availability and price.`;
  return clampString(override ?? (product.whatsappMessage || fallback), 400);
}

export function buildPublicProductWriteData(
  product: ProductItem,
  actorUid: string,
  options?: { overrideName?: string; overrideWhatsapp?: string }
) {
  const cleanName = clampString(options?.overrideName ?? product.name, 120);
  const rawCat = clampString(product.category, 40).toLowerCase();
  const category = /^[a-z0-9-]{2,40}$/.test(rawCat)
    ? rawCat
    : VALID_CATEGORIES.includes(product.category as CategoryId)
      ? product.category
      : 'guppy';
  const stockStatus: StockStatus = VALID_STOCK_STATUSES.includes(product.stockStatus)
    ? product.stockStatus
    : 'in_stock';
  const showQuantity = Boolean(product.showQuantity);
  const internalQty = clampOptionalInt(product.quantity, 0, 100000);

  return {
    slug: sanitizeSlug(product.slug || cleanName),
    name: cleanName,
    nameMl: clampString(product.nameMl, 160),
    category,
    images: (product.images || []).map((u) => clampString(u, 500)).filter(Boolean).slice(0, 6),
    note: clampString(product.note, 220),
    noteMl: clampString(product.noteMl, 220),
    description: clampString(product.description, 1200),
    descriptionMl: clampString(product.descriptionMl, 1200),
    mediaCredit: clampString(product.mediaCredit, 120),
    mediaCreditMl: clampString(product.mediaCreditMl, 120),
    price: clampOptionalInt(product.price, 0, 1000000),
    stockStatus,
    // Public doc exposes quantity ONLY when showQuantity is enabled; internal stock lives in /productPrivate
    quantity: showQuantity ? internalQty : null,
    showQuantity,
    visible: product.visible !== false,
    featured: Boolean(product.featured),
    featuredRank: clampBoundInt(product.featuredRank, 99, 0, 10000),
    addedOrder: clampBoundInt(product.addedOrder, Date.now(), 0, 10000000000000),
    whatsappMessage: resolveWhatsappMessage(product, cleanName, options?.overrideWhatsapp),
    updatedBy: makeShortActorId(actorUid),
  };
}

export function buildPrivateProductWriteData(product: ProductItem, actorUid: string) {
  return {
    quantity: clampOptionalInt(product.quantity, 0, 100000),
    manualStockOverride: Boolean(product.manualStockOverride),
    updatedByUid: makeShortActorId(actorUid),
  };
}

export function buildSiteSettingsWriteData(settings: LiveSiteSettings, catalogInitialized: boolean) {
  return {
    catalogInitialized,
    fullAddress: clampString(settings.fullAddress, 300),
    openingHours: clampString(settings.openingHours, 160),
    aboutParagraph: clampString(settings.aboutParagraph, 1200),
    shippingDetails: clampString(settings.shippingDetails, 600),
    typicalReplyTime: clampString(settings.typicalReplyTime, 80),
    whatsappNumber: clampString(settings.whatsappNumber, 24),
    youtubeUrl: sanitizeHttpsUrl(settings.youtubeUrl, 300) ?? '',
    facebookUrl: sanitizeHttpsUrl(settings.facebookUrl, 300) ?? '',
    instagramUrl: sanitizeHttpsUrl(settings.instagramUrl, 300) ?? '',
    mapsUrl: sanitizeHttpsUrl(settings.mapsUrl, 300) ?? '',
    heroLine1: clampString(settings.heroLine1 || 'LIVE', 32),
    heroLine2: clampString(settings.heroLine2 || 'COLOUR', 32),
    heroLine3: clampString(settings.heroLine3 || 'FARM', 32),
  };
}
