import React, { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { CategoryId } from './config/siteConfig';
import { FirebaseProvider } from './context/FirebaseContext';
import { ProductItem, StoreProvider, useStore } from './context/StoreContext';
import { Navbar } from './components/Navbar';
import { MobileMenu } from './components/MobileMenu';
import { Hero } from './components/Hero';
import { MobileTabBar } from './components/MobileTabBar';
import { CartFeedbackLayer } from './components/CartFeedbackLayer';
import { SeoStructuredData } from './components/SeoStructuredData';
import { ErrorBoundary } from './components/ErrorBoundary';

const ADMIN_ENABLED = import.meta.env.VITE_ENABLE_ADMIN !== 'false';

const FeaturedProducts = lazy(() => import('./components/FeaturedProducts').then((m) => ({ default: m.FeaturedProducts })));
const OrderSteps = lazy(() => import('./components/OrderSteps').then((m) => ({ default: m.OrderSteps })));
const Story = lazy(() => import('./components/Story').then((m) => ({ default: m.Story })));
const InstagramSection = lazy(() => import('./components/InstagramSection').then((m) => ({ default: m.InstagramSection })));
const YouTubeSection = lazy(() => import('./components/YouTubeSection').then((m) => ({ default: m.YouTubeSection })));
const GoogleReviewsSection = lazy(() => import('./components/GoogleReviewsSection').then((m) => ({ default: m.GoogleReviewsSection })));
const FaqSection = lazy(() => import('./components/FaqSection').then((m) => ({ default: m.FaqSection })));
const WholesaleForm = lazy(() => import('./components/WholesaleForm').then((m) => ({ default: m.WholesaleForm })));
const VisitFarm = lazy(() => import('./components/VisitFarm').then((m) => ({ default: m.VisitFarm })));
const Footer = lazy(() => import('./components/Footer').then((m) => ({ default: m.Footer })));
const QuickViewModal = lazy(() => import('./components/QuickViewModal').then((m) => ({ default: m.QuickViewModal })));
const CartDrawer = lazy(() => import('./components/CartDrawer').then((m) => ({ default: m.CartDrawer })));
const AdminPage = ADMIN_ENABLED
  ? lazy(() => import('./components/admin/AdminPage').then((m) => ({ default: m.AdminPage })))
  : null;

const SectionSkeleton: React.FC<{ minHeight: string; bg?: string }> = ({ minHeight, bg = 'bg-[#0C0C0D]' }) => (
  <div aria-hidden="true" className={`w-full ${minHeight} ${bg} py-14`}>
    <div className="site-container space-y-4">
      <div className="h-4 w-28 rounded bg-[#1E1E20]" />
      <div className="h-8 w-64 max-w-[80%] rounded bg-[#1E1E20]" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-3">
        <div className="h-48 rounded-xl bg-[#151516] border border-[#2A2A2E]" />
        <div className="h-48 rounded-xl bg-[#151516] border border-[#2A2A2E]" />
        <div className="hidden lg:block h-48 rounded-xl bg-[#151516] border border-[#2A2A2E]" />
        <div className="hidden lg:block h-48 rounded-xl bg-[#151516] border border-[#2A2A2E]" />
      </div>
    </div>
  </div>
);

const isAdminPath = (pathname: string, hash: string): boolean => {
  if (!ADMIN_ENABLED) return false;
  const clean = pathname.replace(/\/+$/, '');
  return clean === '/admin' || clean.endsWith('/admin') || hash === '#/admin';
};

const isStorefrontPath = (pathname: string): boolean => {
  const clean = pathname.replace(/\/+$/, '');
  return clean === '' || clean === '/' || clean === '/index.html';
};

const NotFoundView: React.FC<{ onBackToStore: () => void }> = ({ onBackToStore }) => {
  const { lang } = useStore();
  const isMl = lang === 'ml';
  return (
    <main className="min-h-screen bg-[#0C0C0D] text-[#D7D7DC] flex items-center justify-center px-5 py-16">
      <div className="w-full max-w-md rounded-2xl metal-card p-7 sm:p-9 text-center space-y-4">
        <p className="label-text text-[#FF5EBB]">404</p>
        <h1 className="text-2xl font-bold text-[#F4F4F6]">{isMl ? 'പേജ് കണ്ടെത്തിയില്ല' : 'Page not found'}</h1>
        <p className="text-sm text-[#A6A6AE] leading-relaxed">
          {isMl
            ? 'നിങ്ങൾ തിരയുന്ന പേജ് നിലവിലില്ല. Midhula Farm Hut സ്റ്റോറിലേക്ക് മടങ്ങുക'
            : 'The link you opened does not exist on Midhula Farm Hut. Head back to browse live ornamental fish varieties'}
        </p>
        <div className="flex flex-col sm:flex-row gap-2.5 justify-center pt-2">
          <a href="/" onClick={(e) => { e.preventDefault(); onBackToStore(); }} className="btn-pill btn-pill-hero btn-primary !min-h-[44px]">
            {isMl ? 'ഹോം പേജിലേക്ക് മടങ്ങുക' : 'Back to Midhula Farm Hut'}
          </a>
        </div>
      </div>
    </main>
  );
};

function scrollToTargetId(targetId: string) {
  let attempts = 0;
  const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const tryScroll = () => {
    const el = document.getElementById(targetId);
    if (el) { el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' }); return; }
    if (++attempts < 10) window.setTimeout(tryScroll, 200);
  };
  tryScroll();
}

function useDeepLinkScroll() {
  useEffect(() => {
    const sync = () => {
      const hash = window.location.hash.toLowerCase();
      if (hash === '#store') scrollToTargetId('products');
      else if (hash === '#wholesale') scrollToTargetId('wholesale');
    };
    sync();
    window.addEventListener('hashchange', sync);
    window.addEventListener('popstate', sync);
    return () => { window.removeEventListener('hashchange', sync); window.removeEventListener('popstate', sync); };
  }, []);
}

const StorefrontMainSections: React.FC<{
  activeCategory: CategoryId | 'all';
  onCategoryChange: (c: CategoryId | 'all') => void;
  onOpenQuickView: (p: ProductItem, triggerEl?: HTMLElement | null) => void;
}> = ({ activeCategory, onCategoryChange, onOpenQuickView }) => (
  <main id="main-content">
    <ErrorBoundary variant="section" title="Unable to display hero banner" description="Tap below to reload the introduction banner, or scroll down to browse our live fish catalog.">
      <Hero />
    </ErrorBoundary>
    <ErrorBoundary variant="section" title="Unable to load the fish store" description="A temporary connection issue stopped the catalog from loading. Tap Try Again or message us on WhatsApp.">
      <Suspense fallback={<SectionSkeleton minHeight="min-h-[680px]" bg="bg-[#0C0C0D]" />}>
        <FeaturedProducts activeCategory={activeCategory} onCategoryChange={onCategoryChange} onQuickView={onOpenQuickView} />
      </Suspense>
    </ErrorBoundary>
    <Suspense fallback={<SectionSkeleton minHeight="min-h-[280px]" bg="bg-[#0C0C0D]" />}>
      <Story />
      <InstagramSection />
    </Suspense>
    <Suspense fallback={<SectionSkeleton minHeight="min-h-[420px]" bg="bg-[#151516]" />}>
      <OrderSteps />
    </Suspense>
    <Suspense fallback={<SectionSkeleton minHeight="min-h-[460px]" bg="bg-[#0C0C0D]" />}>
      <YouTubeSection />
      <GoogleReviewsSection />
      <FaqSection />
      <ErrorBoundary variant="section" title="Unable to load wholesale enquiry form" description="A temporary issue prevented the wholesale form from loading. Tap Try Again or message us directly on WhatsApp.">
        <WholesaleForm />
      </ErrorBoundary>
      <VisitFarm />
    </Suspense>
  </main>
);

const StorefrontShell: React.FC = () => {
  const { t, cartOpen } = useStore();
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuTrigger, setMenuTrigger] = useState<HTMLElement | null>(null);
  const [activeCategory, setActiveCategory] = useState<CategoryId | 'all'>('all');
  const [quickViewProduct, setQuickViewProduct] = useState<ProductItem | null>(null);
  const [quickViewTrigger, setQuickViewTrigger] = useState<HTMLElement | null>(null);

  useDeepLinkScroll();

  const handleOpenMenu = useCallback((el?: HTMLElement | null) => {
    setMenuTrigger(el ?? (document.activeElement as HTMLElement | null));
    setMenuOpen(true);
  }, []);

  const handleOpenQuickView = useCallback((product: ProductItem, el?: HTMLElement | null) => {
    setQuickViewTrigger(el ?? (document.activeElement as HTMLElement | null));
    setQuickViewProduct(product);
  }, []);

  return (
    <div className="mfh-water-page relative min-h-screen text-[#D7D7DC] overflow-x-clip">
      <div aria-hidden="true" className="mfh-water-backdrop">
        <div className="mfh-water-rays" />
        <div className="mfh-water-caustics" />
      </div>
      <div className="relative z-[1]">
        <a href="#main-content" className="skip-link">{t('skipToContent')}</a>
        <Navbar onOpenMenu={handleOpenMenu} />
        <MobileMenu open={menuOpen} onClose={() => setMenuOpen(false)} restoreFocusTo={menuTrigger} />
        <StorefrontMainSections
          activeCategory={activeCategory} onCategoryChange={setActiveCategory}
          onOpenQuickView={handleOpenQuickView}
        />
        <Suspense fallback={<div className="min-h-[240px]" aria-hidden="true" />}>
          <Footer />
        </Suspense>
        {quickViewProduct && <Suspense fallback={null}><QuickViewModal product={quickViewProduct} onClose={() => setQuickViewProduct(null)} restoreFocusTo={quickViewTrigger} /></Suspense>}
        {cartOpen && (
          <ErrorBoundary
            variant="section"
            title="Unable to open enquiry cart"
            description="Couldn't prepare the message, please try again or message us directly on WhatsApp."
          >
            <Suspense fallback={null}>
              <CartDrawer />
            </Suspense>
          </ErrorBoundary>
        )}
        <CartFeedbackLayer />
        <MobileTabBar onOpenMenu={handleOpenMenu} />
      </div>
    </div>
  );
};

type AppRoute = 'store' | 'admin' | 'not_found';

const resolveAppRoute = (): AppRoute => {
  if (typeof window === 'undefined') return 'store';
  const { pathname, hash } = window.location;
  if (isAdminPath(pathname, hash)) return 'admin';
  return isStorefrontPath(pathname) ? 'store' : 'not_found';
};

export function App() {
  const [route, setRoute] = useState<AppRoute>(resolveAppRoute);

  useEffect(() => {
    const sync = () => setRoute(resolveAppRoute());
    window.addEventListener('popstate', sync);
    window.addEventListener('hashchange', sync);
    return () => { window.removeEventListener('popstate', sync); window.removeEventListener('hashchange', sync); };
  }, []);

  const navigateToStorefront = useCallback(() => {
    try { window.history.pushState({}, '', '/'); } catch { window.location.hash = ''; }
    setRoute('store');
    window.scrollTo({ top: 0 });
  }, []);

  const showAdmin = route === 'admin';
  const isNotFound = route === 'not_found';

  return (
    <FirebaseProvider isAdminRoute={showAdmin}>
      <StoreProvider>
        <SeoStructuredData isAdminRoute={showAdmin} isNotFoundRoute={isNotFound} />
        {showAdmin && AdminPage ? (
          <ErrorBoundary variant="page" title="Unable to load Farm Admin" description="A network hiccup prevented the admin panel from loading. Reload to try again." onBack={navigateToStorefront} backLabel="Back to Store">
            <Suspense fallback={<div className="min-h-screen bg-[#0C0C0D] text-[#D7D7DC] flex items-center justify-center"><div className="flex items-center gap-3 text-sm text-[#A6A6AE]"><span className="w-4 h-4 rounded-full border-2 border-[#D61F93] border-t-transparent animate-spin" /><span>Loading Farm Admin…</span></div></div>}>
              <AdminPage onBackToStore={navigateToStorefront} />
            </Suspense>
          </ErrorBoundary>
        ) : isNotFound ? (
          <NotFoundView onBackToStore={navigateToStorefront} />
        ) : (
          <StorefrontShell />
        )}
      </StoreProvider>
    </FirebaseProvider>
  );
}

export default App;
