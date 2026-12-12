import defaultProductsData from '../data/products.json';
import { isAllowedImageHost } from '../config/imageHosts';
import { CategoryId, isFilled, siteConfig, StockStatus } from '../config/siteConfig';
import type { LiveSiteSettings, ProductItem } from '../types';

export type { LiveSiteSettings };

export const VALID_CATEGORIES: CategoryId[] = ['guppy', 'platy', 'betta', 'shrimp', 'crayfish', 'cichlid', 'supplies'];
export const VALID_STOCK_STATUSES: StockStatus[] = ['in_stock', 'low_stock', 'pre_order', 'out_of_stock'];
export const PRODUCTS_CACHE_KEY = 'mfh_products_cache_v1';
export const SETTINGS_CACHE_KEY = 'mfh_settings_cache_v1';
export const PRODUCTS_QUERY_LIMIT = 60;

export const DEFAULT_SITE_SETTINGS: LiveSiteSettings = {
  catalogInitialized: false,
  fullAddress: siteConfig.business.fullAddress,
  openingHours: siteConfig.business.openingHours,
  aboutParagraph: siteConfig.business.aboutParagraph,
  shippingDetails: siteConfig.business.shippingDetails,
  typicalReplyTime: siteConfig.business.typicalReplyTime,
  whatsappNumber: siteConfig.whatsapp.displayNumber,
  youtubeUrl: siteConfig.socials.youtube.url,
  facebookUrl: siteConfig.socials.facebook.url,
  instagramUrl: siteConfig.socials.instagram.url,
  mapsUrl: siteConfig.socials.googleMaps.url,
  heroLine1: 'LIVE',
  heroLine2: 'COLOUR',
  heroLine3: 'FARM',
};

export const DEFAULT_PRODUCTS: ProductItem[] = (defaultProductsData as ProductItem[]).map((item, idx) => ({
  ...item,
  nameMl: item.nameMl || '',
  quantity: typeof item.quantity === 'number' ? Math.max(0, Math.min(100000, Math.round(item.quantity))) : null,
  showQuantity: Boolean(item.showQuantity),
  manualStockOverride: Boolean(item.manualStockOverride),
  visible: item.visible !== false,
  featured: typeof item.featured === 'boolean' ? item.featured : idx < 8,
}));

export function readJsonCache<T>(key: string): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function writeJsonCache(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors
  }
}

export const clampString = (val: string | undefined | null, maxLen: number): string =>
  String(val ?? '').trim().slice(0, maxLen);

export function makeShortActorId(uidOrSeed: string | null | undefined): string {
  const cleaned = String(uidOrSeed || '')
    .replace(/[^a-zA-Z0-9_-]+/g, '')
    .slice(0, 12);
  return cleaned ? `staff-${cleaned}` : 'staff-admin';
}

export function sanitizeImageUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 600) return null;
  if (/^\/(?:src\/)?assets\/[a-zA-Z0-9/_.-]+$/.test(trimmed)) return trimmed;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' && isAllowedImageHost(parsed.hostname) ? trimmed : null;
  } catch {
    return null;
  }
}

export function sanitizeHttpsUrl(raw: unknown, maxLen = 300): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > maxLen) return null;
  try {
    return new URL(trimmed).protocol === 'https:' ? trimmed : null;
  } catch {
    return null;
  }
}

export function sanitizeSlug(input: string): string {
  const cleaned = input.toLowerCase().trim().replace(/[^a-z0-9-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 100);
  return cleaned.length >= 2 ? cleaned : `item-${Date.now().toString(36)}`;
}

export function deriveSmartStockStatus(quantity: number | null | undefined, current: StockStatus, manual: boolean): StockStatus {
  if (current === 'pre_order' || manual || typeof quantity !== 'number' || !Number.isFinite(quantity)) return current;
  return quantity <= 0 ? 'out_of_stock' : quantity <= 3 ? 'low_stock' : 'in_stock';
}

export function formatRelativeTime(epochMs: number | null | undefined): string {
  if (!epochMs || !Number.isFinite(epochMs)) return 'Recently';
  const diffSec = Math.max(0, Math.floor((Date.now() - epochMs) / 1000));
  if (diffSec < 45) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return days < 30 ? `${days}d ago` : new Date(epochMs).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function normalizeWhatsAppDigits(rawNumber: string | null | undefined): string {
  const digits = String(rawNumber || '').replace(/[^0-9]/g, '');
  if (!digits) return siteConfig.whatsapp.internationalNumber;
  return digits.length === 10 ? `91${digits}` : digits;
}

const cleanStr = (v: unknown, max: number, fallback = ''): string => {
  if (typeof v !== 'string') return fallback;
  const t = v.trim();
  return !t || t.toLowerCase() === 'undefined' ? fallback : t.slice(0, max);
};

const clampedInt = (v: unknown, min: number, max: number): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v >= min ? Math.min(max, Math.round(v)) : null;

const extractTimestampMs = (val: unknown): number | null => {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis?: () => number }).toMillis === 'function') {
    const ms = (val as { toMillis: () => number }).toMillis();
    return Number.isFinite(ms) ? ms : null;
  }
  return null;
};

function buildParsedProduct(
  id: string,
  data: Record<string, unknown>,
  name: string,
  slug: string,
  category: CategoryId,
): ProductItem {
  const featuredRank = clampedInt(data.featuredRank, 0, 10000) ?? 99;
  const images = Array.isArray(data.images) ? data.images.map(sanitizeImageUrl).filter((u): u is string => Boolean(u)).slice(0, 6) : [];
  const stockStatus = VALID_STOCK_STATUSES.includes(data.stockStatus as StockStatus) ? (data.stockStatus as StockStatus) : 'in_stock';
  return {
    id,
    slug,
    name,
    nameMl: cleanStr(data.nameMl, 160),
    category,
    images,
    mediaCredit: cleanStr(data.mediaCredit, 120),
    mediaCreditMl: cleanStr(data.mediaCreditMl, 120),
    note: cleanStr(data.note, 220),
    noteMl: cleanStr(data.noteMl, 220),
    description: cleanStr(data.description, 1200),
    descriptionMl: cleanStr(data.descriptionMl, 1200),
    price: clampedInt(data.price, 0, 1000000),
    stockStatus,
    quantity: clampedInt(data.quantity, 0, 100000),
    showQuantity: data.showQuantity === true,
    manualStockOverride: data.manualStockOverride === true,
    visible: data.visible !== false,
    featured: typeof data.featured === 'boolean' ? data.featured : featuredRank <= 8,
    featuredRank,
    addedOrder: clampedInt(data.addedOrder, 0, Number.MAX_SAFE_INTEGER) ?? 1,
    whatsappMessage: cleanStr(data.whatsappMessage, 400, `Hi ${siteConfig.business.name}, I'd like to ask about ${name}.`),
    updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy.slice(0, 160) : '',
    updatedAt: extractTimestampMs(data.updatedAt),
    createdAt: extractTimestampMs(data.createdAt),
  };
}

export function parseProductDoc(d: { id: string; data: () => Record<string, unknown> }, strict = true): ProductItem | null {
  const data = d.data();
  if (!data || typeof data !== 'object') return null;
  const rawName = cleanStr(data.name, 120);
  const rawSlug = cleanStr(data.slug, 100);
  const isValidCat = VALID_CATEGORIES.includes(data.category as CategoryId);
  if (strict && (rawName.length < 2 || (!rawSlug && !d.id.trim()) || !isValidCat)) return null;
  return buildParsedProduct(
    d.id,
    data,
    rawName || 'Unnamed Variety',
    rawSlug || d.id.trim().slice(0, 100),
    isValidCat ? (data.category as CategoryId) : 'guppy',
  );
}

export function sanitizeCachedProducts(raw: unknown): ProductItem[] | null {
  if (!Array.isArray(raw)) return null;
  return raw.flatMap((item) => {
    if (!item || typeof item !== 'object') return [];
    const rec = item as Record<string, unknown>;
    const id = typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim() : '';
    const parsed = id ? parseProductDoc({ id, data: () => rec }, true) : null;
    return parsed ? [parsed] : [];
  });
}

const optFact = (v: unknown, legacy?: string): string => {
  if (typeof v !== 'string') return '';
  const t = v.trim();
  return !isFilled(t) || (legacy && t === legacy) ? '' : t;
};

const pickStr = (v: unknown, fb: string): string => (typeof v === 'string' && v.trim() ? v : fb);

export function parseSettingsDoc(d: Record<string, unknown>): LiveSiteSettings {
  const addr = typeof d.fullAddress === 'string' ? d.fullAddress.trim() : '';
  const legacyAddr = 'Nooluvally, Mupliyam Chembuchira Road, Chembuchira, Thrissur - 680684, Kerala, India';
  return {
    catalogInitialized: Boolean(d.catalogInitialized),
    fullAddress: !addr || addr.includes('[FILL') || addr.includes('[CONFIRM') || addr === legacyAddr ? siteConfig.business.fullAddress : addr,
    openingHours: optFact(d.openingHours, '9:00 AM – 6:00 PM (Mon – Sun)'),
    aboutParagraph: optFact(d.aboutParagraph),
    shippingDetails: optFact(d.shippingDetails),
    typicalReplyTime: optFact(d.typicalReplyTime),
    whatsappNumber: pickStr(d.whatsappNumber, DEFAULT_SITE_SETTINGS.whatsappNumber),
    youtubeUrl: pickStr(d.youtubeUrl, DEFAULT_SITE_SETTINGS.youtubeUrl),
    facebookUrl: pickStr(d.facebookUrl, DEFAULT_SITE_SETTINGS.facebookUrl),
    instagramUrl: pickStr(d.instagramUrl, DEFAULT_SITE_SETTINGS.instagramUrl || siteConfig.socials.instagram.url),
    mapsUrl: pickStr(d.mapsUrl, DEFAULT_SITE_SETTINGS.mapsUrl),
    heroLine1: pickStr(d.heroLine1, DEFAULT_SITE_SETTINGS.heroLine1),
    heroLine2: pickStr(d.heroLine2, DEFAULT_SITE_SETTINGS.heroLine2),
    heroLine3: pickStr(d.heroLine3, DEFAULT_SITE_SETTINGS.heroLine3),
  };
}
