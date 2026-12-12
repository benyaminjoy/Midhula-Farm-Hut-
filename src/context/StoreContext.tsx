import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { siteConfig } from '../config/siteConfig';
import type { CartItem, FlyToCartEvent, LanguageCode, ProductItem } from '../types';
import { cleanPrintableText, truncateGraphemes } from '../utils/textSafe';

export type { CartItem, FlyToCartEvent, ProductItem };

interface StoreContextValue {
  cartItems: CartItem[]; cartCount: number; cartNumericTotal: number | null;
  cartOpen: boolean; setCartOpen: (open: boolean) => void;
  addToCart: (product: ProductItem, quantity?: number, originEl?: HTMLElement | null) => void;
  removeFromCart: (productId: string) => void;
  updateQuantity: (productId: string, quantity: number, maxCap?: number | null) => void;
  updateItemNote: (productId: string, note: string) => void;
  clearCart: () => void; registerCartTarget: (el: HTMLElement | null) => void;
  flyEvent: FlyToCartEvent | null; toastMessage: string | null; showToast: (msg: string) => void;
  lang: LanguageCode; setLang: (lang: LanguageCode) => void; t: (key: string) => string;
}

const CART_KEY = 'mfh_cart_v1';
const MAX_LINES = 20;
const MAX_QTY = 999;
const StoreContext = createContext<StoreContextValue | null>(null);

const readJson = <T,>(key: string, fallback: T): T => {
  if (typeof window === 'undefined') return fallback;
  try { const raw = window.localStorage.getItem(key); return raw ? (JSON.parse(raw) as T) : fallback; } catch { return fallback; }
};

export const getDisplayProductName = (product: ProductItem, lang: LanguageCode): string =>
  lang === 'ml' && product.nameMl?.trim() ? product.nameMl.trim() : product.name;

export const getDisplayCategoryLabel = (categoryId: string, lang: LanguageCode): string => {
  const match = siteConfig.categories.find((c) => c.id === categoryId);
  if (!match) return categoryId;
  return lang === 'ml' ? match.labelMl : match.label;
};

const positiveInt = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(MAX_QTY, Math.floor(v)) : null;

function sanitizeCartEntry(entry: unknown): CartItem | null {
  if (!entry || typeof entry !== 'object') return null;
  const o = entry as Partial<CartItem>;
  const qtyRaw = Number(o.quantity);
  if (typeof o.productId !== 'string' || !o.productId.trim() || !Number.isFinite(qtyRaw) || qtyRaw < 1) return null;
  const cap = positiveInt(o.maxQuantity);
  return {
    productId: o.productId.trim().slice(0, 120),
    name: typeof o.name === 'string' ? truncateGraphemes(o.name, 140) : 'Item',
    category: typeof o.category === 'string' ? o.category.slice(0, 40) : 'guppy',
    image: typeof o.image === 'string' ? o.image.slice(0, 600) : '',
    price: typeof o.price === 'number' && Number.isFinite(o.price) && o.price >= 0 ? o.price : null,
    quantity: Math.max(1, Math.min(cap ?? MAX_QTY, Math.floor(qtyRaw))),
    maxQuantity: cap,
    note: '',
  };
}

function sanitizeCartItems(raw: unknown): CartItem[] {
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object' && Array.isArray((raw as { items?: unknown }).items)
      ? (raw as { items: unknown[] }).items
      : [];
  return list
    .map((entry) => sanitizeCartEntry(entry))
    .filter((item): item is CartItem => item !== null)
    .slice(0, MAX_LINES);
}

function findVisibleTargetRect(targets: Set<HTMLElement>): DOMRect | null {
  for (const el of targets) {
    if (!el.isConnected) { targets.delete(el); continue; }
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return r;
  }
  return null;
}

function useCartFeedback() {
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [flyEvent, setFlyEvent] = useState<FlyToCartEvent | null>(null);
  const toastTimer = useRef<number | null>(null);
  const flyTimer = useRef<number | null>(null);
  const cartTargets = useRef<Set<HTMLElement>>(new Set());

  useEffect(() => () => {
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    if (flyTimer.current) window.clearTimeout(flyTimer.current);
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastMessage(null), 2400);
  }, []);

  const registerCartTarget = useCallback((el: HTMLElement | null) => { if (el) cartTargets.current.add(el); }, []);

  const launchFly = useCallback((originEl?: HTMLElement | null) => {
    if (!originEl || typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const targetRect = findVisibleTargetRect(cartTargets.current);
    if (!targetRect) return;
    const fromRect = originEl.getBoundingClientRect();
    setFlyEvent({ id: Date.now(), fromX: fromRect.left + fromRect.width * 0.5, fromY: fromRect.top + fromRect.height * 0.5, toX: targetRect.left + targetRect.width * 0.5, toY: targetRect.top + targetRect.height * 0.5 });
    if (flyTimer.current) window.clearTimeout(flyTimer.current);
    flyTimer.current = window.setTimeout(() => setFlyEvent(null), 620);
  }, []);

  return { toastMessage, flyEvent, showToast, registerCartTarget, launchFly };
}

function applyCartAdd(prev: CartItem[], product: ProductItem, quantity: number, lang: LanguageCode) {
  const exposedCap = product.showQuantity ? positiveInt(product.quantity) : null;
  const cap = exposedCap ?? MAX_QTY;
  const qty = Math.max(1, Math.min(cap, Number.isFinite(quantity) ? Math.floor(quantity) : 1));
  const displayName = getDisplayProductName(product, lang);
  const price = typeof product.price === 'number' && Number.isFinite(product.price) ? product.price : null;
  const existing = prev.find((i) => i.productId === product.id);
  if (existing) {
    return { next: prev.map((i) => (i.productId === product.id ? { ...i, name: displayName, price, maxQuantity: exposedCap, quantity: Math.min(cap, i.quantity + qty) } : i)), limitHit: false, displayName };
  }
  if (prev.length >= MAX_LINES) return { next: prev, limitHit: true, displayName };
  return { next: [...prev, { productId: product.id, name: displayName, category: product.category, image: product.images[0] || '', price, quantity: qty, maxQuantity: exposedCap, note: '' }], limitHit: false, displayName };
}

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [cartItems, setCartItems] = useState<CartItem[]>(() => sanitizeCartItems(readJson(CART_KEY, [])));
  const [lang, setLang] = useState<LanguageCode>('en');
  const [cartOpen, setCartOpen] = useState(false);
  const { toastMessage, flyEvent, showToast, registerCartTarget, launchFly } = useCartFeedback();
  const lastAdd = useRef({ productId: '', ts: 0 });

  useEffect(() => {
    try {
      const persisted = cartItems.map(({ note: _omitNote, ...rest }) => ({ ...rest, note: '' }));
      window.localStorage.setItem(CART_KEY, JSON.stringify({ updatedAt: Date.now(), items: persisted }));
    } catch { /* quota */ }
  }, [cartItems]);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

  const addToCart = useCallback((product: ProductItem, quantity = 1, originEl?: HTMLElement | null) => {
    if (product.stockStatus === 'out_of_stock') return;
    const now = Date.now();
    if (lastAdd.current.productId === product.id && now - lastAdd.current.ts < 350) return;
    lastAdd.current = { productId: product.id, ts: now };
    let hitLimit = false;
    let addedName = getDisplayProductName(product, lang);
    setCartItems((prev) => {
      const res = applyCartAdd(prev, product, quantity, lang);
      hitLimit = res.limitHit;
      addedName = res.displayName;
      return res.next;
    });
    if (hitLimit) {
      showToast(lang === 'ml' ? `ലിസ്റ്റിൽ പരമാവധി ${MAX_LINES} ഇനങ്ങൾ മാത്രമേ ചേർക്കാനാകൂ` : `Cart limit reached (max ${MAX_LINES} items per enquiry)`);
      return;
    }
    launchFly(originEl);
    showToast(lang === 'ml' ? `ലിസ്റ്റിൽ ചേർത്തു — ${addedName}` : `Added to cart — ${addedName}`);
  }, [lang, launchFly, showToast]);

  const removeFromCart = useCallback((id: string) => setCartItems((prev) => prev.filter((i) => i.productId !== id)), []);
  const updateQuantity = useCallback((productId: string, quantity: number, maxCap?: number | null) => {
    if (!Number.isFinite(quantity)) return;
    const floored = Math.floor(quantity);
    if (floored <= 0) { setCartItems((prev) => prev.filter((i) => i.productId !== productId)); return; }
    setCartItems((prev) => prev.map((i) => (i.productId === productId ? { ...i, quantity: Math.max(1, Math.min(positiveInt(maxCap) ?? positiveInt(i.maxQuantity) ?? MAX_QTY, floored)) } : i)));
  }, []);
  const updateItemNote = useCallback((productId: string, note: string) => {
    const clean = truncateGraphemes(cleanPrintableText(note), 120);
    setCartItems((prev) => prev.map((i) => (i.productId === productId ? { ...i, note: clean } : i)));
  }, []);
  const clearCart = useCallback(() => {
    setCartItems([]);
    showToast(lang === 'ml' ? 'എൻക്വയറി ലിസ്റ്റ് മായ്ച്ചു' : 'Cart cleared');
  }, [lang, showToast]);
  const t = useCallback((key: string) => siteConfig.translations[lang]?.[key] ?? siteConfig.translations.en[key] ?? key, [lang]);
  const cartCount = useMemo(() => cartItems.reduce((s, i) => s + i.quantity, 0), [cartItems]);
  const cartNumericTotal = useMemo(() => (cartItems.length && cartItems.every((i) => typeof i.price === 'number') ? cartItems.reduce((s, i) => s + (i.price || 0) * i.quantity, 0) : null), [cartItems]);

  const value = useMemo<StoreContextValue>(() => ({
    cartItems, cartCount, cartNumericTotal, cartOpen, setCartOpen, addToCart, removeFromCart,
    updateQuantity, updateItemNote, clearCart, registerCartTarget, flyEvent, toastMessage, showToast, lang, setLang, t,
  }), [cartItems, cartCount, cartNumericTotal, cartOpen, addToCart, removeFromCart, updateQuantity, updateItemNote, clearCart, registerCartTarget, flyEvent, toastMessage, showToast, lang, t]);

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
};

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
