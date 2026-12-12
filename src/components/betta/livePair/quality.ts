import type { BettaQuality, ResolvedBettaQuality } from './types';

export interface BatteryManagerLike {
  charging: boolean;
  level: number;
  addEventListener: (type: string, listener: () => void) => void;
  removeEventListener: (type: string, listener: () => void) => void;
}

export interface NavigatorExtended extends Navigator {
  deviceMemory?: number;
  connection?: { saveData?: boolean; effectiveType?: string };
  getBattery?: () => Promise<BatteryManagerLike>;
}

export interface LivePairQualityConfig {
  tier: ResolvedBettaQuality;
  lowQuality: boolean;
  maxDpr: number;
  texWidth: number;
  texHeight: number;
  finTexSize: number;
  finResMul: number;
  radialSegs: number;
  eyeRings: number;
  eyeSegs: number;
  solverIters: number;
  moteCount: number;
  maxFps: number;
}

export const LIVE_PAIR_QUALITY_CONFIGS: Record<ResolvedBettaQuality, LivePairQualityConfig> = {
  low: {
    tier: 'low',
    lowQuality: true,
    maxDpr: 1.0,
    texWidth: 1024,
    texHeight: 512,
    finTexSize: 1024,
    finResMul: 0.60,
    radialSegs: 24,
    eyeRings: 10,
    eyeSegs: 14,
    solverIters: 2,
    moteCount: 16,
    maxFps: 30,
  },
  medium: {
    tier: 'medium',
    lowQuality: false,
    maxDpr: 1.5,
    texWidth: 1024,
    texHeight: 512,
    finTexSize: 1024,
    finResMul: 0.84,
    radialSegs: 30,
    eyeRings: 12,
    eyeSegs: 16,
    solverIters: 3,
    moteCount: 24,
    maxFps: 60,
  },
  high: {
    tier: 'high',
    lowQuality: false,
    maxDpr: 2.0,
    texWidth: 2048,
    texHeight: 1024,
    finTexSize: 1024,
    finResMul: 1.0,
    radialSegs: 36,
    eyeRings: 14,
    eyeSegs: 18,
    solverIters: 4,
    moteCount: 30,
    maxFps: 60,
  },
};

const SESSION_TIER_KEY = 'mfh_betta_tier';
const TIER_ORDER: Record<ResolvedBettaQuality, number> = { low: 0, medium: 1, high: 2 };

export function hasHardStaticFlag(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = navigator as NavigatorExtended;
  if (nav.connection?.saveData) return true;
  return new URLSearchParams(window.location.search).get('static') === '1';
}

export function isDebugOverlayEnabled(): boolean {
  if (!import.meta.env.DEV || typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('debug') === '1';
}

export function readQueryTier(): ResolvedBettaQuality | null {
  if (typeof window === 'undefined') return null;
  const raw = new URLSearchParams(window.location.search).get('tier')?.toLowerCase();
  if (raw === 'low' || raw === 'eco') return 'low';
  if (raw === 'medium' || raw === 'med') return 'medium';
  if (raw === 'high') return 'high';
  return null;
}

export function isMobileViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) || window.innerWidth < 768;
}

function readSessionTier(): ResolvedBettaQuality | null {
  try {
    const v = sessionStorage.getItem(SESSION_TIER_KEY);
    if (v === 'low' || v === 'medium' || v === 'high') return v;
  } catch {
    // Ignore storage errors
  }
  return null;
}

export function saveSessionTier(tier: ResolvedBettaQuality): void {
  try {
    sessionStorage.setItem(SESSION_TIER_KEY, tier);
  } catch {
    // Ignore storage errors
  }
}

export function resolveLivePairQuality(requested: BettaQuality = 'auto'): LivePairQualityConfig {
  const forced = readQueryTier();
  if (forced) return LIVE_PAIR_QUALITY_CONFIGS[forced];
  if (requested !== 'auto') return LIVE_PAIR_QUALITY_CONFIGS[requested];

  const nav = (typeof navigator !== 'undefined' ? navigator : {}) as NavigatorExtended;
  const mem = typeof nav.deviceMemory === 'number' ? nav.deviceMemory : 4;
  const cores = typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : 4;
  const mobile = isMobileViewport();

  let picked: ResolvedBettaQuality = 'high';
  if (mobile || mem <= 2 || cores <= 2) {
    picked = 'low';
  } else if (mem <= 4 || cores <= 4) {
    picked = 'medium';
  }

  const sessionFloor = readSessionTier();
  if (sessionFloor && TIER_ORDER[sessionFloor] < TIER_ORDER[picked]) {
    picked = sessionFloor;
  }
  return LIVE_PAIR_QUALITY_CONFIGS[picked];
}

export interface LivePairFpsSample {
  fps: number;
  nextTier: ResolvedBettaQuality | null;
  simplifyLow: boolean;
}

export interface LivePairFpsMonitor {
  sample: (dtSec: number) => LivePairFpsSample;
  getFps: () => number;
  getTier: () => ResolvedBettaQuality;
}

/**
 * 2-second FPS check: drops High -> Medium -> Low when under 30 FPS.
 * If already Low and still under 30 FPS, signals simplifyLow (reduces solver/motes)
 * while keeping the royal-blue male betta active.
 */
export function createLivePairFpsMonitor(initialTier: ResolvedBettaQuality): LivePairFpsMonitor {
  let tier = initialTier;
  let elapsed = 0;
  let frames = 0;
  let lastFps = 60;
  let simplified = false;
  const locked = readQueryTier() !== null;

  return {
    sample(dtSec: number): LivePairFpsSample {
      if (dtSec > 0 && dtSec < 0.5) {
        elapsed += dtSec;
        frames += 1;
      }
      let nextTier: ResolvedBettaQuality | null = null;
      let simplifyLow = false;

      if (elapsed >= 2.0 && frames > 0) {
        lastFps = Math.round(frames / elapsed);
        elapsed = 0;
        frames = 0;

        if (!locked && lastFps < 30) {
          if (tier !== 'low') {
            tier = tier === 'high' ? 'medium' : 'low';
            saveSessionTier(tier);
            nextTier = tier;
          } else if (!simplified) {
            simplified = true;
            simplifyLow = true;
          }
        }
      }
      return { fps: lastFps, nextTier, simplifyLow };
    },
    getFps: () => lastFps,
    getTier: () => tier,
  };
}
