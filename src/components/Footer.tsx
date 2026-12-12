import React, { useEffect, useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { siteConfig } from '../config/siteConfig';
import { useFirebase } from '../context/FirebaseContext';
import { useStore } from '../context/StoreContext';
import { useWhatsApp } from '../hooks/useWhatsApp';
import { resolveResponsiveImage } from '../utils/responsiveImage';

const LINK_CLS =
  'min-h-[44px] min-w-[44px] justify-center px-2.5 inline-flex items-center text-xs sm:text-sm font-medium text-[#D7D7DC] hover:text-[#FF5EBB] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF5EBB] rounded transition-colors whitespace-nowrap';

const BackToTopButton: React.FC<{ showTop: boolean; lang: string; onClick: () => void }> = ({ showTop, lang, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={lang === 'ml' ? 'മുകളിലേക്ക് പോകുക' : 'Back to top'}
    className={`hidden md:inline-flex fixed right-6 bottom-20 md:bottom-24 z-40 w-11 h-11 rounded-full bg-[#1E1E20]/95 border border-[#3A3A3F] hover:border-[#D61F93] text-[#F4F4F6] hover:text-[#FF5EBB] shadow-[0_8px_22px_rgba(0,0,0,0.55)] items-center justify-center transition-all duration-200 cursor-pointer ${
      showTop ? 'opacity-100 translate-y-0 pointer-events-auto' : 'opacity-0 translate-y-3 pointer-events-none'
    }`}
  >
    <svg width="20" height="22" viewBox="0 0 20 22" fill="none" aria-hidden="true">
      <path d="M10 2C12.8 4.8 14.2 8.4 13.2 12.6C12.7 14.6 11.7 16.2 10.6 17.4C13 18.6 14.4 20.1 13.5 21C11.6 19.6 10.7 19.4 10 19.4C9.3 19.4 8.4 19.6 6.5 21C5.6 20.1 7 18.6 9.4 17.4C8.3 16.2 7.3 14.6 6.8 12.6C5.8 8.4 7.2 4.8 10 2Z" fill="currentColor" />
      <circle cx="10" cy="6.6" r="1" fill="#0C0C0D" />
    </svg>
  </button>
);

const FooterBottomBar: React.FC<{ isMl: boolean }> = ({ isMl }) => (
  <div className="pt-3 border-t border-[#2A2A2E] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-1.5 text-xs text-[#A6A6AE]">
    <p className="leading-snug">
      © {new Date().getFullYear()} {siteConfig.business.name}
    </p>
    <p className="leading-snug flex flex-wrap items-center gap-x-1">
      <span>{isMl ? 'വെബ്സൈറ്റ് രൂപകൽപ്പന:' : 'Website designed by'}</span>
      <a
        href="https://vessatech.in"
        target="_blank"
        rel="noopener noreferrer"
        title="VESSA Technologies (vessatech.in)"
        className="min-h-[44px] inline-flex items-center px-1 -my-2.5 font-medium text-[#D7D7DC] hover:text-[#FF5EBB] underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF5EBB] rounded-sm transition-colors"
      >
        VESSA Technologies
      </a>
    </p>
  </div>
);

export const Footer: React.FC = () => {
  const { href, linkProps } = useWhatsApp(siteConfig.whatsapp.ctaOrderMessage);
  const { liveSettings } = useFirebase();
  const { lang } = useStore();
  const [logoFailed, setLogoFailed] = useState(false);
  const [showTop, setShowTop] = useState(false);
  const isMl = lang === 'ml';

  useEffect(() => {
    const onScroll = () => setShowTop(window.scrollY > window.innerHeight);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const scrollTop = () =>
    window.scrollTo({ top: 0, behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });

  const logoImg = resolveResponsiveImage(siteConfig.business.logoPath, 'thumbnail');
  const shortAddress = isMl ? siteConfig.business.locationMl : siteConfig.business.location;
  const igUrl = liveSettings.instagramUrl || siteConfig.socials.instagram.url;
  const ytUrl = liveSettings.youtubeUrl || siteConfig.socials.youtube.url;
  const mapsUrl = liveSettings.mapsUrl || siteConfig.socials.googleMaps.url;

  return (
    <>
      <footer id="contact" className="bg-[#0C0C0D] text-[#D7D7DC] border-t border-[#2A2A2E] py-4 md:py-8">
        <div className="site-container space-y-3">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2 xl:gap-6">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0">
              {!logoFailed ? (
                <img
                  src={logoImg.src}
                  srcSet={logoImg.srcSet}
                  sizes="36px"
                  alt=""
                  width={36}
                  height={36}
                  loading="lazy"
                  decoding="async"
                  onError={() => setLogoFailed(true)}
                  className="w-9 h-9 rounded-full object-cover border border-[#3A3A3F] bg-[#151516] shrink-0"
                />
              ) : (
                <div className="w-9 h-9 rounded-full bg-[#151516] border border-[#3A3A3F] flex items-center justify-center font-display text-[11px] font-bold text-[#F4F4F6] shrink-0">
                  MFH
                </div>
              )}
              <span className="font-display text-xs sm:text-sm font-bold uppercase tracking-[0.06em] text-[#F4F4F6]">
                {siteConfig.business.name}
              </span>
              <span aria-hidden="true" className="text-[#3A3A3F]">·</span>
              <span className="text-xs sm:text-sm text-[#A6A6AE]">{shortAddress}</span>
              <span aria-hidden="true" className="text-[#3A3A3F]">·</span>
              <a
                href={href}
                {...linkProps}
                className="min-h-[44px] px-1.5 inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#2FD14F] hover:text-[#47DF65] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2FD14F] rounded transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>WhatsApp {siteConfig.whatsapp.displayNumber}</span>
              </a>
            </div>

            <nav aria-label={isMl ? 'ഫൂട്ടർ ലിങ്കുകൾ' : 'Footer navigation'} className="flex flex-wrap items-center -mx-2.5 shrink-0">
              <a href="#products" className={LINK_CLS}>{isMl ? 'ഇനങ്ങൾ' : 'Browse'}</a>
              <a href="#visit" className={LINK_CLS}>{isMl ? 'ബന്ധപ്പെടുക' : 'Contact'}</a>
              <a href={igUrl} target="_blank" rel="noopener noreferrer" className={LINK_CLS}>{isMl ? 'ഇൻസ്റ്റാഗ്രാം' : 'Instagram'}</a>
              <a href={ytUrl} target="_blank" rel="noopener noreferrer" className={LINK_CLS}>{isMl ? 'യൂട്യൂബ്' : 'YouTube'}</a>
              <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className={LINK_CLS}>{isMl ? 'മാപ്പ്' : 'Maps'}</a>
            </nav>
          </div>

          <FooterBottomBar isMl={isMl} />
        </div>
      </footer>
      <div aria-hidden="true" className="h-[68px] md:hidden bg-[#0C0C0D]" />
      <BackToTopButton showTop={showTop} lang={lang} onClick={scrollTop} />
    </>
  );
};
