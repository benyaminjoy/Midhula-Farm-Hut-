import React, { useEffect, useRef, useState } from 'react';
import { Menu, MessageCircle, ShoppingBag } from 'lucide-react';
import { siteConfig } from '../config/siteConfig';
import { useStore } from '../context/StoreContext';
import { useWhatsApp } from '../hooks/useWhatsApp';
import { resolveResponsiveImage } from '../utils/responsiveImage';

function useActiveNavSection() {
  const [scrolled, setScrolled] = useState(false);
  const [activeSection, setActiveSection] = useState('products');

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const els = siteConfig.navLinks.map((n) => document.getElementById(n.id)).filter((el): el is HTMLElement => Boolean(el));
    if (els.length === 0) return;
    const io = new IntersectionObserver(
      (entries) => {
        const hit = entries.filter((e) => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (hit?.target.id) setActiveSection(hit.target.id);
      },
      { rootMargin: '-25% 0px -55% 0px', threshold: [0.1, 0.35] }
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  return { scrolled, activeSection };
}

const NavbarLogo: React.FC<{ lang: 'en' | 'ml' }> = ({ lang }) => {
  const [logoFailed, setLogoFailed] = useState(false);
  const logoImg = resolveResponsiveImage(siteConfig.business.logoPath, 'thumbnail');
  return (
    <a
      href="#top"
      aria-label={lang === 'ml' ? 'Midhula Farm Hut — മുകളിലേക്ക് പോകുക' : 'Midhula Farm Hut — back to top'}
      className="flex items-center gap-2 sm:gap-3 group min-h-[44px] min-w-0 shrink"
    >
      {!logoFailed ? (
        <img src={logoImg.src} srcSet={logoImg.srcSet} sizes="48px" alt="" width={48} height={48} decoding="async" fetchPriority="high" onError={() => setLogoFailed(true)} className="w-9 h-9 md:w-11 md:h-11 lg:w-12 lg:h-12 rounded-full object-cover border border-[#3A3A3F] bg-[#151516] shadow-[0_2px_10px_rgba(0,0,0,0.55)] shrink-0" />
      ) : (
        <div className="w-9 h-9 md:w-11 md:h-11 lg:w-12 lg:h-12 rounded-full bg-[#151516] border border-[#3A3A3F] flex items-center justify-center font-display text-xs font-bold text-[#F4F4F6] shrink-0">MFH</div>
      )}
      <div className="flex flex-col leading-none shrink-0">
        <span className="font-display text-[12px] sm:text-[13px] xl:text-[14px] font-bold uppercase tracking-[0.06em] sm:tracking-[0.07em] xl:tracking-[0.08em] text-[#F4F4F6] group-hover:text-[#FF5EBB] transition-colors whitespace-nowrap">
          <span className="sm:hidden">Midhula</span>
          <span className="hidden sm:inline">{siteConfig.business.name}</span>
        </span>
        <span className="hidden sm:block font-accent text-[11px] uppercase tracking-[0.12em] text-[#A6A6AE] mt-1 truncate">
          {lang === 'ml' ? 'നൂലുവള്ളി · തൃശ്ശൂർ' : 'Nooluvally · Thrissur'}
        </span>
      </div>
    </a>
  );
};

export const Navbar: React.FC<{ onOpenMenu: (triggerEl?: HTMLElement | null) => void }> = ({ onOpenMenu }) => {
  const { scrolled, activeSection } = useActiveNavSection();
  const { cartCount, setCartOpen, registerCartTarget, lang, setLang, t } = useStore();
  const { href, linkProps } = useWhatsApp(siteConfig.whatsapp.heroOrderMessage);
  const desktopCartRef = useRef<HTMLButtonElement | null>(null);
  const mobileCartRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    registerCartTarget(desktopCartRef.current);
    registerCartTarget(mobileCartRef.current);
  }, [registerCartTarget]);

  const cartAriaLabel = lang === 'ml'
    ? `എൻക്വയറി ലിസ്റ്റ് തുറക്കുക (${cartCount} ഇനങ്ങൾ)`
    : `Open enquiry cart (${cartCount} items)`;

  const toggleLanguage = () => setLang(lang === 'en' ? 'ml' : 'en');
  const langToggleAria = lang === 'en' ? 'Switch language to Malayalam' : 'ഇംഗ്ലീഷിലേക്ക് മാറ്റുക';

  return (
    <header className={`sticky top-0 z-40 transition-colors duration-200 border-b bg-[#0C0C0D]/[0.96] backdrop-blur-md ${scrolled ? 'border-[#3A3A3F] shadow-[0_8px_24px_rgba(0,0,0,0.55)]' : 'border-[#2A2A2E]'}`}>
      <div className="site-container h-14 md:h-[72px] flex items-center justify-between gap-2 sm:gap-4 lg:gap-5 xl:gap-8">
        <NavbarLogo lang={lang} />
        <nav aria-label={lang === 'ml' ? 'പ്രധാന നാവിഗേഷൻ' : 'Main navigation'} className="hidden lg:flex items-center gap-4 xl:gap-6">
          {siteConfig.navLinks.map((link) => {
            const active = activeSection === link.id;
            return (
              <a key={link.id} href={link.href} className={`relative min-h-[44px] min-w-[44px] justify-center inline-flex items-center text-[14px] font-medium transition-colors whitespace-nowrap shrink-0 hover:underline hover:underline-offset-8 hover:decoration-[#D61F93]/60 ${active ? 'text-[#F4F4F6]' : 'text-[#D7D7DC] hover:text-[#F4F4F6]'}`}>
                {lang === 'ml' ? link.mlLabel : link.label}
                {active && <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[2px] bg-[#D61F93]" />}
              </a>
            );
          })}
        </nav>
        <div className="hidden lg:flex items-center gap-2 shrink-0">
          <button type="button" onClick={toggleLanguage} aria-label={langToggleAria} className="min-h-[44px] min-w-[44px] px-3 rounded-lg border border-[#3A3A3F] bg-[#151516] text-[#D7D7DC] hover:text-[#F4F4F6] hover:border-[#D61F93] inline-flex items-center justify-center text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer">
            <span>{lang === 'en' ? 'മലയാളം' : 'EN'}</span>
          </button>
          <button ref={desktopCartRef} type="button" onClick={() => setCartOpen(true)} aria-label={cartAriaLabel} className="relative min-h-[44px] min-w-[44px] px-3.5 rounded-lg border border-[#3A3A3F] bg-[#151516] text-[#F4F4F6] hover:border-[#D61F93] inline-flex items-center justify-center gap-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer">
            <ShoppingBag className="w-4 h-4 text-[#D7D7DC]" />
            <span>{lang === 'ml' ? 'ലിസ്റ്റ്' : 'Enquiry'}</span>
            {cartCount > 0 && <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#D61F93] text-white font-accent text-[11px] font-semibold inline-flex items-center justify-center tabular-nums">{cartCount}</span>}
          </button>
          <a href={href} {...linkProps} className="min-h-[44px] px-4 rounded-lg bg-[#2FD14F] hover:bg-[#47DF65] text-[#0C0C0D] text-[14px] font-bold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0">
            <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{lang === 'ml' ? 'വാട്‌സ്ആപ്പ്' : 'WhatsApp'}</span>
          </a>
        </div>
        <div className="flex lg:hidden items-center gap-1.5 shrink-0">
          <button type="button" onClick={toggleLanguage} aria-label={langToggleAria} className="min-h-[44px] min-w-[44px] px-2.5 rounded-lg border border-[#3A3A3F] bg-[#151516] text-[#D7D7DC] hover:text-[#F4F4F6] hover:border-[#D61F93] inline-flex items-center justify-center text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer">
            <span>{lang === 'en' ? 'മല' : 'EN'}</span>
          </button>
          <a href={href} {...linkProps} className="hidden md:inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 rounded-lg bg-[#2FD14F] hover:bg-[#47DF65] text-[#0C0C0D] text-xs font-bold transition-colors">
            <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" /><span>{t('orderWhatsApp')}</span>
          </a>
          <button ref={mobileCartRef} type="button" onClick={() => setCartOpen(true)} aria-label={cartAriaLabel} className="hidden md:inline-flex relative min-h-[44px] min-w-[44px] rounded-lg border border-[#3A3A3F] bg-[#151516] text-[#F4F4F6] hover:border-[#D61F93] items-center justify-center cursor-pointer">
            <ShoppingBag className="w-4 h-4 text-[#D7D7DC]" />
            {cartCount > 0 && <span className="absolute top-1 right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#D61F93] text-white font-accent text-[10px] font-semibold flex items-center justify-center tabular-nums">{cartCount}</span>}
          </button>
          <button type="button" onClick={(e) => onOpenMenu(e.currentTarget)} aria-label={lang === 'ml' ? 'മെനു തുറക്കുക' : 'Open navigation menu'} className="hidden md:inline-flex min-h-[44px] min-w-[44px] rounded-lg border border-[#3A3A3F] bg-[#151516] text-[#F4F4F6] hover:border-[#D61F93] items-center justify-center cursor-pointer">
            <Menu className="w-5 h-5" />
          </button>
        </div>
      </div>
    </header>
  );
};
