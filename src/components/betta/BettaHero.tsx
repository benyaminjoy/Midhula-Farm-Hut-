import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { initLiveBettaRenderer } from './livePair/renderer';
import {
  hasHardStaticFlag,
  isDebugOverlayEnabled,
  type BatteryManagerLike,
  type NavigatorExtended,
} from './livePair/quality';
import type { BettaDebugInfo, BettaHeroProps } from './livePair/types';

export type { BettaHeroProps, BettaQuality } from './livePair/types';

const STAGE_BG_STYLE = {
  background: 'radial-gradient(ellipse at 65% 15%, #072834 0%, #021118 58%, #01060A 100%)',
} as const;

const BettaDebugHud: React.FC<{ info: BettaDebugInfo | null }> = ({ info }) => {
  if (!import.meta.env.DEV || !info) return null;
  return (
    <div
      data-testid="betta-debug-hud"
      className="pointer-events-none absolute top-3 right-3 z-30 max-w-[260px] rounded-lg border border-cyan-400/35 bg-[#021017]/90 px-3 py-2 font-mono text-[11px] leading-snug text-cyan-100 shadow-lg"
    >
      <div>tier: {info.tier}{info.simplified ? ' (simplified)' : ''} | fps: {info.fps}</div>
      <div>speed: {info.speedBls.toFixed(2)} BL/s (avg: {info.avgSpeedBls.toFixed(2)})</div>
      {info.errors > 0 && <div className="text-amber-300">errors: {info.errors}</div>}
      {info.contextLost && <div className="text-amber-300">webgl: context lost</div>}
      <div className="mt-1.5 border-t border-cyan-400/20 pt-1">
        <div className="font-semibold text-cyan-200">
          action: {info.action} ({info.timeLeft.toFixed(1)}s)
        </div>
        <div>mood: {info.mood}</div>
        <div className="text-cyan-300/80">
          next: {info.nextQueue[0]} &rarr; {info.nextQueue[1]}
        </div>
        {info.female && (
          <div className="mt-1 border-t border-cyan-400/15 pt-1 text-pink-200/90">
            female: {info.female.action} ({info.female.timeLeft.toFixed(1)}s) | {info.female.mood}
          </div>
        )}
      </div>
    </div>
  );
};

function usePowerSaverStatic(): boolean {
  const [staticMode, setStaticMode] = useState<boolean>(hasHardStaticFlag);
  useEffect(() => {
    const nav = navigator as NavigatorExtended;
    if (nav.connection?.saveData) {
      setStaticMode(true);
      return;
    }
    let battery: BatteryManagerLike | null = null;
    let mounted = true;
    const syncBattery = () => {
      if (mounted && battery && !battery.charging && battery.level <= 0.2) setStaticMode(true);
    };
    nav.getBattery?.().then((b) => {
      if (!mounted) return;
      battery = b;
      syncBattery();
      b.addEventListener('chargingchange', syncBattery);
      b.addEventListener('levelchange', syncBattery);
    }).catch(() => {});
    return () => {
      mounted = false;
      battery?.removeEventListener('chargingchange', syncBattery);
      battery?.removeEventListener('levelchange', syncBattery);
    };
  }, []);
  return staticMode;
}

function useLiveBettaLifecycle(params: {
  containerRef: React.RefObject<HTMLDivElement | null>;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  heroRef?: React.RefObject<HTMLElement | null>;
  textBlockRef?: React.RefObject<HTMLDivElement | null>;
  quality: NonNullable<BettaHeroProps['quality']>;
  useStaticFallback: boolean;
  debugEnabled: boolean;
  onVisible: () => void;
  onReady: () => void;
  onFatalError: () => void;
  onDebugUpdate: (info: BettaDebugInfo) => void;
  onContextLostChange: (lost: boolean) => void;
  onViewportChange: (inViewport: boolean) => void;
}) {
  const {
    containerRef, canvasRef, heroRef, textBlockRef, quality,
    useStaticFallback, debugEnabled, onVisible, onReady, onFatalError,
    onDebugUpdate, onContextLostChange, onViewportChange,
  } = params;

  useEffect(() => {
    if (useStaticFallback || !containerRef.current || !canvasRef.current) return;
    const handle = initLiveBettaRenderer({
      container: containerRef.current,
      canvas: canvasRef.current,
      heroEl: heroRef?.current || containerRef.current,
      textBlockRef,
      quality,
      onVisible,
      onReady,
      onFatalError,
      onDebugUpdate: debugEnabled ? onDebugUpdate : undefined,
      onContextLostChange,
      onViewportChange,
    });
    return () => {
      handle.cleanup();
    };
  }, [
    containerRef, canvasRef, useStaticFallback, quality, heroRef, textBlockRef,
    debugEnabled, onVisible, onReady, onFatalError, onDebugUpdate,
    onContextLostChange, onViewportChange,
  ]);
}

const BettaFallbackStill: React.FC = () => (
  <img
    src="/assets/betta-still-1200.webp"
    srcSet="/assets/betta-still-600.webp 600w, /assets/betta-still-1200.webp 1200w"
    sizes="100vw"
    alt="Royal blue halfmoon male betta at Midhula Farm Hut"
    width={1200}
    height={675}
    decoding="async"
    className="absolute inset-0 z-10 block w-full h-full object-cover object-[70%_58%] md:object-[76%_50%]"
  />
);

const BettaStageView: React.FC<{
  containerRef: React.RefObject<HTMLDivElement | null>;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  useStaticFallback: boolean;
  showStillFallback: boolean;
  liveReady: boolean;
  debugEnabled: boolean;
  debugInfo: BettaDebugInfo | null;
}> = ({
  containerRef, canvasRef, useStaticFallback, showStillFallback,
  liveReady, debugEnabled, debugInfo,
}) => (
  <div ref={containerRef} className="relative w-full h-full overflow-hidden select-none" style={STAGE_BG_STYLE}>
    {showStillFallback && <BettaFallbackStill />}
    {!useStaticFallback && (
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className={`absolute inset-0 z-10 block w-full h-full cursor-pointer transition-opacity duration-500 ${
          liveReady && !showStillFallback ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      />
    )}
    {import.meta.env.DEV && debugEnabled && <BettaDebugHud info={debugInfo} />}
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-32 bg-gradient-to-t from-[#020E14] via-[#020E14]/50 to-transparent"
    />
  </div>
);

/**
 * Live WebGL Royal Sapphire Halfmoon male Betta showcase.
 * Displays the single male betta still fallback on reduced motion,
 * hidden tab, off-screen viewport, power-saver, unsupported WebGL, or WebGL context loss.
 */
export const BettaHero: React.FC<BettaHeroProps> = ({
  quality = 'auto',
  reducedMotion,
  heroRef,
  textBlockRef,
  onAvailabilityChange,
  onReady,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const readyRef = useRef(false);
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;

  const powerSaverStatic = usePowerSaverStatic();
  const debugEnabled = useMemo(() => import.meta.env.DEV && isDebugOverlayEnabled(), []);
  const [webglFailed, setWebglFailed] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [fishVisible, setFishVisible] = useState(false);
  const [inViewport, setInViewport] = useState(true);
  const [tabHidden, setTabHidden] = useState(() =>
    typeof document !== 'undefined' ? document.hidden : false,
  );
  const [debugInfo, setDebugInfo] = useState<BettaDebugInfo | null>(null);

  useEffect(() => {
    const syncVis = () => setTabHidden(document.hidden);
    document.addEventListener('visibilitychange', syncVis);
    return () => document.removeEventListener('visibilitychange', syncVis);
  }, []);

  const useStaticFallback = Boolean(reducedMotion || powerSaverStatic || webglFailed);
  const showStillFallback = useStaticFallback || contextLost || tabHidden || !inViewport;
  const liveReady = !showStillFallback && fishVisible;

  const emitReadyOnce = useCallback(() => {
    if (readyRef.current) return;
    readyRef.current = true;
    onReadyRef.current?.();
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('mfh:betta-ready'));
  }, []);

  const handleVisible = useCallback(() => setFishVisible(true), []);
  const handleFatalError = useCallback(() => setWebglFailed(true), []);

  useEffect(() => { onAvailabilityChange?.(liveReady); }, [liveReady, onAvailabilityChange]);
  useEffect(() => { if (useStaticFallback) emitReadyOnce(); }, [useStaticFallback, emitReadyOnce]);

  useLiveBettaLifecycle({
    containerRef,
    canvasRef,
    heroRef,
    textBlockRef,
    quality,
    useStaticFallback,
    debugEnabled,
    onVisible: handleVisible,
    onReady: emitReadyOnce,
    onFatalError: handleFatalError,
    onDebugUpdate: setDebugInfo,
    onContextLostChange: setContextLost,
    onViewportChange: setInViewport,
  });

  return (
    <BettaStageView
      containerRef={containerRef}
      canvasRef={canvasRef}
      useStaticFallback={useStaticFallback}
      showStillFallback={showStillFallback}
      liveReady={liveReady}
      debugEnabled={debugEnabled}
      debugInfo={debugInfo}
    />
  );
};

export default BettaHero;
