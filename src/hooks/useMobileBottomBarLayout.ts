import { useEffect, useState } from 'react';
import type React from 'react';

const NON_TEXT_INPUT_TYPES = new Set([
  'checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'color', 'file', 'hidden',
]);

function isEditableField(el: Element | null): el is HTMLElement {
  if (!(el instanceof HTMLElement)) return false;
  if (el.isContentEditable) return true;
  if (el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return true;
  if (el.tagName !== 'INPUT') return false;
  const type = ((el as HTMLInputElement).type || 'text').toLowerCase();
  return !NON_TEXT_INPUT_TYPES.has(type);
}

function isPhoneViewport(): boolean {
  return typeof window !== 'undefined' && window.innerWidth < 768;
}

function computeBarHeight(
  nav: HTMLElement | null,
  inner: HTMLElement | null,
  fab: HTMLElement | null,
): number {
  if (!nav || nav.offsetHeight === 0 || !isPhoneViewport()) return 0;
  const navRect = nav.getBoundingClientRect();
  const innerRect = inner ? inner.getBoundingClientRect() : navRect;
  const fabRect = fab ? fab.getBoundingClientRect() : null;
  const topEdge = fabRect ? Math.min(navRect.top, fabRect.top) : navRect.top;
  return Math.max(0, Math.ceil(Math.max(innerRect.bottom - topEdge, innerRect.height)));
}

function useMeasureBottomBar(
  navRef: React.RefObject<HTMLElement | null>,
  innerRef: React.RefObject<HTMLDivElement | null>,
  fabRef: React.RefObject<HTMLAnchorElement | null>,
) {
  useEffect(() => {
    const root = document.documentElement;
    const sync = () => {
      const height = computeBarHeight(navRef.current, innerRef.current, fabRef.current);
      root.style.setProperty('--bottom-bar-h', `${height}px`);
    };

    sync();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(sync) : null;
    if (ro && navRef.current) ro.observe(navRef.current);
    if (ro && innerRef.current) ro.observe(innerRef.current);

    window.addEventListener('resize', sync, { passive: true });
    window.addEventListener('orientationchange', sync, { passive: true });
    document.fonts?.ready?.then(sync).catch(() => {});

    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', sync);
      window.removeEventListener('orientationchange', sync);
      root.style.setProperty('--bottom-bar-h', '0px');
    };
  }, [navRef, innerRef, fabRef]);
}

function useKeyboardAndFocusVisibility(): boolean {
  const [inputFocused, setInputFocused] = useState(false);
  const [viewportKeyboard, setViewportKeyboard] = useState(false);

  useEffect(() => {
    let blurTimer: number | null = null;
    let scrollTimer: number | null = null;

    const onFocusIn = (e: FocusEvent) => {
      if (blurTimer !== null) { window.clearTimeout(blurTimer); blurTimer = null; }
      const target = e.target instanceof Element ? e.target : null;
      if (!isPhoneViewport() || !isEditableField(target)) { setInputFocused(false); return; }
      setInputFocused(true);

      const canScroll = !target.closest('[role="dialog"]') || Boolean(target.closest('.overflow-y-auto'));
      if (!canScroll) return;
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (scrollTimer !== null) window.clearTimeout(scrollTimer);
      scrollTimer = window.setTimeout(() => {
        if (document.activeElement === target) {
          target.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' });
        }
      }, 60);
    };

    const onFocusOut = () => {
      if (blurTimer !== null) window.clearTimeout(blurTimer);
      blurTimer = window.setTimeout(() => {
        setInputFocused(isPhoneViewport() && isEditableField(document.activeElement));
      }, 120);
    };

    const syncViewport = () => {
      const vv = window.visualViewport;
      if (!vv || !isPhoneViewport()) { setViewportKeyboard(false); return; }
      setViewportKeyboard(window.innerHeight - vv.height > 120);
    };

    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    window.addEventListener('resize', syncViewport, { passive: true });
    window.visualViewport?.addEventListener('resize', syncViewport);

    return () => {
      if (blurTimer !== null) window.clearTimeout(blurTimer);
      if (scrollTimer !== null) window.clearTimeout(scrollTimer);
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
      window.removeEventListener('resize', syncViewport);
      window.visualViewport?.removeEventListener('resize', syncViewport);
    };
  }, []);

  return inputFocused || viewportKeyboard;
}

export function useMobileBottomBarLayout(
  navRef: React.RefObject<HTMLElement | null>,
  innerRef: React.RefObject<HTMLDivElement | null>,
  fabRef: React.RefObject<HTMLAnchorElement | null>,
): boolean {
  useMeasureBottomBar(navRef, innerRef, fabRef);
  const keyboardHidden = useKeyboardAndFocusVisibility();

  useEffect(() => {
    const nav = navRef.current as (HTMLElement & { inert?: boolean }) | null;
    if (nav && 'inert' in nav) nav.inert = keyboardHidden;
  }, [navRef, keyboardHidden]);

  return keyboardHidden;
}
