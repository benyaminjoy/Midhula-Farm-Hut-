import React, { Component, lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, MessageCircle } from 'lucide-react';
import { siteConfig } from '../config/siteConfig';
import { useFirebase } from '../context/FirebaseContext';
import { useStore } from '../context/StoreContext';
import { useWhatsApp } from '../hooks/useWhatsApp';
import { detectDevicePerf } from '../utils/perfTier';
import { preloadBettaHero } from '../utils/bettaPreload';
import { resolveResponsiveImage } from '../utils/responsiveImage';
import { HERO_FARM_PHOTO } from '../content/instagram';
import { MagentaCurveUnderline } from './BrandOrnaments';

const BettaHero = lazy(preloadBettaHero);

class BettaErrorBoundary extends Component<
  { fallback: React.ReactNode; onError?: () => void; children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() { return { hasError: true }; }
  componentDidCatch() { this.props.onError?.(); }
  render() { return this.state.hasError ? this.props.fallback : this.props.children; }
}

const StaticHeroBettaPoster: React.FC<{ showStill?: boolean }> = ({ showStill = false }) => (
  <div
    className="absolute inset-0 overflow-hidden select-none pointer-events-none"
    style={{ background: 'radial-gradient(ellipse at 65% 15%, #072834 0%, #021118 58%, #01060A 100%)' }}
  >
    {showStill && (
      <img
        src="/assets/betta-still-1200.webp"
        srcSet="/assets/betta-still-600.webp 600w, /assets/betta-still-1200.webp 1200w"
        sizes="100vw"
        alt="Royal blue halfmoon male betta at Midhula Farm Hut"
        width={1200}
        height={675}
        decoding="async"
        className="h-full w-full object-cover object-center md:object-[76%_50%]"
      />
    )}
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#020E14] via-[#020E14]/50 to-transparent"
    />
  </div>
);

const notifyBettaReady = () => {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('mfh:betta-ready'));
};

const stripTrailingPeriod = (line: string): string => line.trim().replace(/\.+$/, '');

const HeroCopyColumn: React.FC<{
  textBlockRef: React.RefObject<HTMLDivElement | null>;
  heroRevealed: boolean;
  lines: [string, string, string];
  href: string;
  linkProps: Record<string, string>;
}> = ({ textBlockRef, heroRevealed, lines, href, linkProps }) => {
  const { t } = useStore();
  const widthCls = 'w-full md:w-[48%] lg:w-[44%]';
  return (
    <div className="relative z-10 site-container pt-6 pb-6 sm:pt-8 sm:pb-7 md:py-10 lg:py-14 pointer-events-none">
      <div
        ref={textBlockRef}
        className={`pointer-events-auto text-left space-y-2.5 sm:space-y-3.5 md:space-y-4 ${
          heroRevealed ? 'hero-reveal-active' : ''
        } ${widthCls}`}
      >
        <p className="hero-copy-shadow label-text text-[#FF5EBB]">{t('heroEyebrow')}</p>
        <h1 className="display-xl !leading-[0.9] opacity-100">
          <span className="block chrome-heading">{lines[0]}</span>
          <span className="relative inline-block magenta-word pb-1.5 sm:pb-2">
            {lines[1]}
            <MagentaCurveUnderline className="absolute left-0 bottom-0 !mt-0 !h-[6px] sm:!h-[8px] w-[78%] max-w-[220px]" />
          </span>
          <span className="block chrome-heading">{lines[2]}</span>
        </h1>
        <p className="hero-copy-shadow text-[14.5px] sm:text-[15.5px] leading-snug text-[#D7D7DC] max-w-[38ch]">
          {t('heroSubtitle')}
        </p>
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 pt-1">
          <a
            href="#products"
            className="btn-pill btn-pill-hero btn-primary !min-h-[46px] sm:!min-h-[50px] sm:px-6 shadow-[0_10px_28px_rgba(214,31,147,0.38)] max-w-full"
          >
            <span>{t('browseStore')}</span>
            <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
          </a>
          <a
            href={href}
            {...linkProps}
            className="btn-pill btn-pill-hero btn-whatsapp-charcoal !min-h-[46px] sm:!min-h-[50px] max-w-full"
          >
            <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t('orderWhatsApp')}</span>
          </a>
        </div>
      </div>
    </div>
  );
};

const HeroFarmBackdrop: React.FC = () => {
  const img = resolveResponsiveImage(HERO_FARM_PHOTO.src, 'hero');
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 overflow-hidden select-none">
      <img
        src={img.src}
        srcSet={img.srcSet}
        sizes="100vw"
        alt=""
        width={1200}
        height={800}
        loading="eager"
        decoding="async"
        className="h-full w-full md:w-[58%] object-cover opacity-[0.18] mix-blend-luminosity scale-[1.03]"
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(90deg, rgba(6,13,22,0.78) 0%, rgba(6,13,22,0.58) 40%, rgba(6,13,22,0.92) 72%, rgba(6,13,22,0.96) 100%)',
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(6,13,22,0.62) 0%, rgba(6,13,22,0.18) 38%, rgba(6,13,22,0.88) 100%)',
        }}
      />
    </div>
  );
};

export const Hero: React.FC = () => {
  const { href, linkProps } = useWhatsApp(siteConfig.whatsapp.heroOrderMessage);
  const { liveSettings } = useFirebase();
  const { lang, t } = useStore();
  const heroRef = useRef<HTMLElement | null>(null);
  const textBlockRef = useRef<HTMLDivElement | null>(null);
  const perf = useMemo(() => detectDevicePerf(), []);
  const [reducedMotion, setReducedMotion] = useState(perf.reducedMotion);
  const [heroRevealed, setHeroRevealed] = useState(() =>
    typeof document !== 'undefined' ? !document.getElementById('mfh-intro-loader') : true,
  );
  const shouldUseWebGL = !reducedMotion && perf.tier !== 'static';

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  useEffect(() => {
    const done = () => setHeroRevealed(true);
    window.addEventListener('mfh:intro-done', done, { once: true });
    return () => window.removeEventListener('mfh:intro-done', done);
  }, []);

  useEffect(() => { if (!shouldUseWebGL) notifyBettaReady(); }, [shouldUseWebGL]);

  const heroLines: [string, string, string] = lang === 'ml'
    ? [stripTrailingPeriod(t('heroLine1')), stripTrailingPeriod(t('heroLine2')), stripTrailingPeriod(t('heroLine3'))]
    : [
        stripTrailingPeriod(liveSettings.heroLine1 || t('heroLine1')),
        stripTrailingPeriod(liveSettings.heroLine2 || t('heroLine2')),
        stripTrailingPeriod(liveSettings.heroLine3 || t('heroLine3')),
      ];

  return (
    <section
      id="top"
      ref={heroRef}
      aria-label={lang === 'ml' ? 'Midhula Farm Hut ആമുഖം' : 'Midhula Farm Hut introduction'}
      className="relative bg-[#0C0C0D] md:bg-transparent md:min-h-[calc(100svh-72px)] overflow-hidden flex flex-col justify-start md:justify-center"
    >
      <HeroFarmBackdrop />
      <HeroCopyColumn
        textBlockRef={textBlockRef}
        heroRevealed={heroRevealed}
        lines={heroLines}
        href={href}
        linkProps={linkProps}
      />
      <div
        data-testid="hero-betta-stage"
        className="relative z-[1] w-full h-[340px] min-[390px]:h-[370px] sm:h-[420px] shrink-0 overflow-hidden border-t border-[#2A2A2E] bg-[#020E14] md:border-t-0 md:bg-transparent md:absolute md:inset-0 md:h-auto"
      >
        {shouldUseWebGL ? (
          <BettaErrorBoundary fallback={<StaticHeroBettaPoster showStill />} onError={notifyBettaReady}>
            <Suspense fallback={<StaticHeroBettaPoster />}>
              <BettaHero
                reducedMotion={reducedMotion}
                lang={lang}
                heroRef={heroRef}
                textBlockRef={textBlockRef}
                onReady={notifyBettaReady}
              />
            </Suspense>
          </BettaErrorBoundary>
        ) : (
          <StaticHeroBettaPoster showStill />
        )}
      </div>
    </section>
  );
};
