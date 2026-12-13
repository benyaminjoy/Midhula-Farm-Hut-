import React, { useEffect, useRef, useState } from 'react';
import { Home, ShoppingBag, MessageCircle, ClipboardList, Menu } from 'lucide-react';
import { siteConfig } from '../config/siteConfig';
import { useStore } from '../context/StoreContext';
import { useWhatsApp } from '../hooks/useWhatsApp';
import { useMobileBottomBarLayout } from '../hooks/useMobileBottomBarLayout';

function useActiveMobileTab(): 'home' | 'store' | 'visit' {
  const [activeTab, setActiveTab] = useState<'home' | 'store' | 'visit'>('home');
  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY + 260;
      const visitTop = document.getElementById('visit')?.offsetTop ?? Infinity;
      const storeTop = document.getElementById('products')?.offsetTop ?? Infinity;
      setActiveTab(y >= visitTop ? 'visit' : y >= storeTop ? 'store' : 'home');
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  return activeTab;
}

const TAB_CLS = 'flex flex-col items-center justify-center gap-0.5 min-h-[48px] py-1.5 text-[11px] font-medium transition-colors';

function getTabLabels(lang: string, cartCount: number) {
  const isMl = lang === 'ml';
  return {
    navAria: isMl ? 'മൊബൈൽ നാവിഗേഷൻ' : 'Mobile navigation',
    home: isMl ? 'ഹോം' : 'Home',
    store: isMl ? 'സ്റ്റോർ' : 'Store',
    waAria: isMl ? 'വാട്‌സ്ആപ്പിൽ ഓർഡർ ചെയ്യുക' : 'Order on WhatsApp',
    wa: isMl ? 'വാട്സ്ആപ്പ്' : 'WhatsApp',
    cartAria: isMl ? `ഓർഡർ ലിസ്റ്റ് തുറക്കുക (${cartCount})` : `Open enquiry list (${cartCount} items)`,
    cart: isMl ? 'ലിസ്റ്റ്' : 'Enquiry',
    menuAria: isMl ? 'മെനു തുറക്കുക' : 'Open menu',
    menu: isMl ? 'മെനു' : 'Menu',
  };
}

export const MobileTabBar: React.FC<{ onOpenMenu: (triggerEl?: HTMLElement | null) => void }> = ({ onOpenMenu }) => {
  const { lang, cartCount, setCartOpen } = useStore();
  const { href, linkProps } = useWhatsApp(siteConfig.whatsapp.heroOrderMessage);
  const activeTab = useActiveMobileTab();
  const navRef = useRef<HTMLElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);
  const fabRef = useRef<HTMLAnchorElement | null>(null);
  const keyboardHidden = useMobileBottomBarLayout(navRef, innerRef, fabRef);
  const labels = getTabLabels(lang, cartCount);
  const tabTone = (tab: 'home' | 'store') => (activeTab === tab ? 'text-[#FF5EBB]' : 'text-[#A6A6AE] hover:text-[#F4F4F6]');

  return (
    <nav
      ref={navRef}
      data-mobile-tabbar="true"
      data-keyboard-hidden={keyboardHidden ? 'true' : 'false'}
      aria-hidden={keyboardHidden || undefined}
      aria-label={labels.navAria}
      className={`md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#1E1E20]/94 backdrop-blur-md border-t border-[#3A3A3F] shadow-[0_-10px_30px_rgba(0,0,0,0.55)] transition-[transform,opacity] duration-200 ${
        keyboardHidden ? 'translate-y-full opacity-0 pointer-events-none' : 'translate-y-0 opacity-100'
      }`}
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div ref={innerRef} className="grid grid-cols-5 items-end min-h-[62px] px-1">
        <a href="#top" className={`${TAB_CLS} ${tabTone('home')}`}>
          <Home className="w-[19px] h-[19px]" aria-hidden="true" /><span>{labels.home}</span>
        </a>
        <a href="#products" className={`${TAB_CLS} ${tabTone('store')}`}>
          <ShoppingBag className="w-[19px] h-[19px]" aria-hidden="true" /><span>{labels.store}</span>
        </a>
        <div className="flex flex-col items-center justify-end pb-1.5">
          <a ref={fabRef} data-mobile-fab="true" href={href} {...linkProps} aria-label={labels.waAria} className="-mt-6 w-[52px] h-[52px] rounded-full bg-[#2FD14F] hover:bg-[#47DF65] text-[#0C0C0D] border-2 border-[#0C0C0D] shadow-[0_8px_22px_rgba(47,209,79,0.42)] flex items-center justify-center active:scale-95 transition-transform">
            <MessageCircle className="w-6 h-6" aria-hidden="true" />
          </a>
          <span className="text-[10px] font-semibold text-[#2FD14F] mt-0.5">{labels.wa}</span>
        </div>
        <button type="button" onClick={() => setCartOpen(true)} aria-label={labels.cartAria} className={`relative cursor-pointer ${TAB_CLS} text-[#A6A6AE] hover:text-[#F4F4F6]`}>
          <span className="relative inline-flex">
            <ClipboardList className="w-[19px] h-[19px]" aria-hidden="true" />
            {cartCount > 0 && <span className="absolute -top-1.5 -right-2.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#D61F93] text-white font-accent tabular-nums text-[10px] font-semibold flex items-center justify-center">{cartCount}</span>}
          </span>
          <span>{labels.cart}</span>
        </button>
        <button type="button" onClick={(e) => onOpenMenu(e.currentTarget)} aria-label={labels.menuAria} className={`cursor-pointer ${TAB_CLS} text-[#A6A6AE] hover:text-[#F4F4F6]`}>
          <Menu className="w-[19px] h-[19px]" aria-hidden="true" /><span>{labels.menu}</span>
        </button>
      </div>
    </nav>
  );
};
