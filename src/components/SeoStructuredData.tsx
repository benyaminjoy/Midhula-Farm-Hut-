import React, { useEffect } from 'react';
import { SEO_META } from '../config/seoMeta';
import { isFilled, siteConfig, StockStatus } from '../config/siteConfig';
import { useFirebase } from '../context/FirebaseContext';
import type { LiveSiteSettings, ProductItem } from '../types';
import { resolveResponsiveImage } from '../utils/responsiveImage';

const SCHEMA_SCRIPT_ID = 'mfh-products-jsonld';
const BUSINESS_SCRIPT_ID = 'mfh-business-jsonld';
const ROBOTS_META_ID = 'mfh-robots-meta';

const AVAILABILITY_URI: Record<StockStatus, string> = {
  in_stock: 'https://schema.org/InStock',
  low_stock: 'https://schema.org/LimitedAvailability',
  pre_order: 'https://schema.org/PreOrder',
  out_of_stock: 'https://schema.org/OutOfStock',
};

const toAbsoluteUrl = (urlOrPath: string, siteUrl: string): string => {
  const t = urlOrPath.trim();
  if (!t) return `${siteUrl}${siteConfig.seo.ogImagePath}`;
  return /^https?:\/\//i.test(t) ? t : `${siteUrl}${t.startsWith('/') ? '' : '/'}${t}`;
};

function upsertMetaTag(attr: 'name' | 'property', key: string, content: string): void {
  let el = document.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.content = content;
}

function upsertJsonLdScript(id: string, data: Record<string, unknown>) {
  let el = document.getElementById(id) as HTMLScriptElement | null;
  if (!el) {
    el = document.createElement('script');
    el.id = id;
    el.type = 'application/ld+json';
    document.head.appendChild(el);
  }
  el.textContent = JSON.stringify(data);
}

function applyAdminSeo(title = 'Farm Dashboard') {
  document.title = title;
  upsertMetaTag('name', 'robots', 'noindex, nofollow, noarchive');
  document.querySelector<HTMLMetaElement>(`meta[name="robots"]`)?.setAttribute('id', ROBOTS_META_ID);
  document.querySelector('link[rel="canonical"]')?.remove();
  document.getElementById(SCHEMA_SCRIPT_ID)?.remove();
}

function applyStorefrontMeta(siteUrl: string) {
  document.getElementById(ROBOTS_META_ID)?.remove();
  const meta = SEO_META.home;
  const canonicalUrl = `${siteUrl}/`;
  document.title = meta.title;
  upsertMetaTag('name', 'description', meta.description);
  upsertMetaTag('property', 'og:title', meta.title);
  upsertMetaTag('property', 'og:description', meta.ogDescription);
  upsertMetaTag('property', 'og:url', canonicalUrl);
  upsertMetaTag('name', 'twitter:title', meta.title);
  upsertMetaTag('name', 'twitter:description', meta.twitterDescription);

  let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!canonical) {
    canonical = document.createElement('link');
    canonical.rel = 'canonical';
    document.head.appendChild(canonical);
  }
  canonical.href = canonicalUrl;
}

function syncBusinessJsonLd(siteUrl: string, liveSettings: LiveSiteSettings) {
  const businessEl = document.getElementById(BUSINESS_SCRIPT_ID) as HTMLScriptElement | null;
  if (!businessEl) return;
  const hours = isFilled(liveSettings.openingHours) ? liveSettings.openingHours.trim() : '';
  const data: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    '@id': `${siteUrl}/#business`,
    name: siteConfig.business.name,
    description: `Ornamental fish and aquatic livestock farm at ${liveSettings.fullAddress || siteConfig.business.fullAddress}. Direct orders via WhatsApp.`,
    url: `${siteUrl}/`,
    image: `${siteUrl}${siteConfig.seo.ogImagePath}`,
    logo: `${siteUrl}${siteConfig.business.logoPath}`,
    telephone: '+918129120437',
    address: { '@type': 'PostalAddress', streetAddress: 'Nooluvally, Mupliyam Chembuchira Road, Chembuchira', addressLocality: 'Thrissur', postalCode: '680684', addressRegion: 'Kerala', addressCountry: 'IN' },
    geo: { '@type': 'GeoCoordinates', latitude: 10.3974253, longitude: 76.3461262 },
    hasMap: liveSettings.mapsUrl || siteConfig.socials.googleMaps.url,
    sameAs: [
      liveSettings.youtubeUrl || siteConfig.socials.youtube.url,
      liveSettings.facebookUrl || siteConfig.socials.facebook.url,
      liveSettings.instagramUrl || siteConfig.socials.instagram.url,
    ],
  };
  if (hours) data.openingHours = hours;
  businessEl.textContent = JSON.stringify(data);
}

function buildProductListSchema(siteUrl: string, products: ProductItem[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: `${siteConfig.business.name} — Live Ornamental Fish & Aquatic Livestock Catalog`,
    url: `${siteUrl}/#products`,
    numberOfItems: products.length,
    itemListElement: products.slice(0, 40).map((product, index) => {
      const resolvedImg = product.images?.[0] ? resolveResponsiveImage(product.images[0], 'card').src : siteConfig.seo.ogImagePath;
      const offer: Record<string, unknown> = {
        '@type': 'Offer',
        availability: AVAILABILITY_URI[product.stockStatus],
        url: `${siteUrl}/#products`,
        seller: { '@type': 'LocalBusiness', name: siteConfig.business.name, telephone: siteConfig.business.phoneDisplay },
      };
      if (typeof product.price === 'number' && product.price > 0) { offer.priceCurrency = 'INR'; offer.price = String(product.price); }
      return {
        '@type': 'ListItem',
        position: index + 1,
        item: {
          '@type': 'Product', name: product.name, category: product.category,
          description: product.description || product.note || `${product.name} available via WhatsApp enquiry from ${siteConfig.business.name}.`,
          image: toAbsoluteUrl(resolvedImg, siteUrl), sku: product.slug || product.id,
          brand: { '@type': 'Brand', name: siteConfig.business.name }, offers: offer,
        },
      };
    }),
  };
}

export const SeoStructuredData: React.FC<{ isAdminRoute?: boolean; isNotFoundRoute?: boolean }> = ({
  isAdminRoute = false,
  isNotFoundRoute = false,
}) => {
  const { products, liveSettings } = useFirebase();

  useEffect(() => {
    const siteUrl = (siteConfig.seo.siteUrl || window.location.origin).replace(/\/+$/, '');
    const isAdmin = isAdminRoute || window.location.pathname.replace(/\/+$/, '').endsWith('/admin') || window.location.hash === '#/admin';
    if (isAdmin) return applyAdminSeo('Farm Dashboard');
    if (isNotFoundRoute) return applyAdminSeo('Page Not Found | Midhula Farm Hut');
    applyStorefrontMeta(siteUrl);
    syncBusinessJsonLd(siteUrl, liveSettings);
    if (products.length === 0) { document.getElementById(SCHEMA_SCRIPT_ID)?.remove(); return; }
    upsertJsonLdScript(SCHEMA_SCRIPT_ID, buildProductListSchema(siteUrl, products));
    return () => { document.getElementById(SCHEMA_SCRIPT_ID)?.remove(); };
  }, [products, liveSettings, isAdminRoute, isNotFoundRoute]);

  return null;
};
