import type { ComponentType } from 'react';
import type { BettaHeroProps } from '../components/betta/BettaHero';

type BettaModule = { default: ComponentType<BettaHeroProps> };

let bettaPromise: Promise<BettaModule> | null = null;

/**
 * Starts fetching the BettaHero WebGL chunk once and shares the same Promise
 * between main.tsx (pre-render kick-off) and React.lazy in Hero.tsx.
 */
export function preloadBettaHero(): Promise<BettaModule> {
  if (!bettaPromise) {
    bettaPromise = import('../components/betta/BettaHero');
  }
  return bettaPromise;
}

interface NavigatorPreloadLike extends Navigator {
  deviceMemory?: number;
  connection?: { saveData?: boolean };
}

/**
 * Kicks off BettaHero chunk loading immediately before React renders the page,
 * skipping only /admin or devices where WebGL cannot run.
 */
export function maybePreloadBettaHeroOnBoot(): void {
  if (typeof window === 'undefined') return;
  const cleanPath = (window.location.pathname || '').replace(/\/+$/, '').toLowerCase();
  const hash = (window.location.hash || '').toLowerCase();
  if (cleanPath === '/admin' || cleanPath.endsWith('/admin') || hash === '#/admin') {
    return;
  }
  const reducedMotion = Boolean(
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  );
  const nav = navigator as NavigatorPreloadLike;
  const saveData = Boolean(nav.connection?.saveData);
  const mem = typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null;
  if (reducedMotion || saveData || (mem !== null && mem <= 1)) {
    return;
  }
  void preloadBettaHero();
}
