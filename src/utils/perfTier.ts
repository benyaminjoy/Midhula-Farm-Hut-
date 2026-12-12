export type DevicePerfTier = 'static' | 'eco' | 'medium' | 'high';

interface NavigatorPerf extends Navigator {
  deviceMemory?: number;
  connection?: { saveData?: boolean; effectiveType?: string };
}

export interface PerfDetectionResult {
  tier: DevicePerfTier;
  isLowEnd: boolean;
  shouldSkipIntro: boolean;
  hasWebGL: boolean;
  reducedMotion: boolean;
  saveData: boolean;
  isPhone: boolean;
  staticReason: string | null;
}

const SSR_DEFAULT: PerfDetectionResult = {
  tier: 'high', isLowEnd: false, shouldSkipIntro: true, hasWebGL: true,
  reducedMotion: false, saveData: false, isPhone: false, staticReason: null,
};

let cachedWebGL: boolean | null = null;

export function detectWebGLSupport(): boolean {
  if (cachedWebGL !== null) return cachedWebGL;
  if (typeof document === 'undefined') return false;
  try {
    const c = document.createElement('canvas');
    cachedWebGL = Boolean(c.getContext('webgl2') || c.getContext('webgl') || c.getContext('experimental-webgl'));
    return cachedWebGL;
  } catch {
    cachedWebGL = false;
    return false;
  }
}

function resolveStaticReason(reducedMotion: boolean, saveData: boolean, mem: number | null, hasWebGL: boolean): string | null {
  if (reducedMotion) return 'prefers-reduced-motion';
  if (saveData) return 'save-data';
  if (mem !== null && mem <= 1) return `low-memory(mem=${mem})`;
  return hasWebGL ? null : 'no-webgl';
}

function resolvePerfTier(staticReason: string | null, isPhone: boolean, isTablet: boolean, mem: number | null, cores: number | null): DevicePerfTier {
  if (staticReason) return 'static';
  if (isPhone || (mem !== null && mem <= 4) || (cores !== null && cores <= 4)) return 'eco';
  return isTablet ? 'medium' : 'high';
}

function isSlowConnection(nav: NavigatorPerf): boolean {
  const effType = nav.connection?.effectiveType || '';
  return effType === 'slow-2g' || effType === '2g';
}

function readNavMetrics(nav: NavigatorPerf) {
  const reducedMotion = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const saveData = Boolean(nav.connection?.saveData);
  const mem = typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null;
  const cores = typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : null;
  const lowMem = mem !== null && mem <= 1;
  const blocked = reducedMotion || saveData || lowMem;
  const hasWebGL = !blocked && detectWebGLSupport();
  const isLowEnd = blocked || isSlowConnection(nav) || !hasWebGL;
  return { reducedMotion, saveData, mem, cores, hasWebGL, isLowEnd };
}

export function detectDevicePerf(): PerfDetectionResult {
  if (typeof window === 'undefined') return SSR_DEFAULT;
  const m = readNavMetrics(navigator as NavigatorPerf);
  const isPhone = /Mobi|Android|iPhone|iPod/i.test(navigator.userAgent) || window.innerWidth < 768;
  const isTablet = !isPhone && window.innerWidth < 1024;
  const staticReason = resolveStaticReason(m.reducedMotion, m.saveData, m.mem, m.hasWebGL);
  const tier = resolvePerfTier(staticReason, isPhone, isTablet, m.mem, m.cores);
  if (m.isLowEnd && typeof document !== 'undefined') document.documentElement.dataset.perf = 'low';
  return {
    tier, isLowEnd: m.isLowEnd, shouldSkipIntro: m.isLowEnd,
    hasWebGL: m.hasWebGL, reducedMotion: m.reducedMotion, saveData: m.saveData, isPhone, staticReason,
  };
}
