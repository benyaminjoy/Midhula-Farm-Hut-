import { BRAND_PROFILE } from '../content/brand';
import { EN_COPY } from '../content/en';
import { ML_COPY } from '../content/ml';
import { SEO_META } from './seoMeta';
import type {
  CategoryId,
  CategoryItem,
  FaqItem,
  GalleryItem,
  LanguageCode,
  MarqueeSpeciesItem,
  StockStatus,
  TrustPolicyItem,
  WhyMidhulaCard,
  YouTubeVideoItem,
} from '../types';

export type {
  CategoryId,
  CategoryItem,
  FaqItem,
  GalleryItem,
  LanguageCode,
  MarqueeSpeciesItem,
  StockStatus,
  TrustPolicyItem,
  WhyMidhulaCard,
  YouTubeVideoItem,
};

function resolveRuntimeSiteUrl(): string {
  const env = (import.meta as { env?: Record<string, unknown> }).env;
  const configured = (env?.VITE_SITE_URL as string | undefined)?.trim().replace(/\/+$/, '');
  if (configured && /^https?:\/\//i.test(configured)) return configured;
  if (typeof window !== 'undefined' && window.location?.origin) return window.location.origin.replace(/\/+$/, '');
  return '';
}

const cat = (
  id: CategoryId,
  label: string,
  labelMl: string,
  image: string,
  alt: string,
  dark = false,
  wide = false,
): CategoryItem => ({
  id,
  label,
  labelMl,
  shortLabel: label,
  image,
  alt,
  accentGradient: `linear-gradient(145deg, ${dark ? '#1E1E20' : '#29292C'} 0%, #0C0C0D 100%)`,
  ...(wide ? { wide: true } : {}),
});

export const siteConfig = {
  seo: {
    siteUrl: resolveRuntimeSiteUrl(),
    ogImagePath: '/assets/og-cover.jpg',
    title: SEO_META.home.title,
    description: SEO_META.home.description,
  },
  business: {
    name: BRAND_PROFILE.name,
    type: 'Ornamental fish and aquatic livestock farm',
    shortLocation: 'Thrissur, Kerala',
    location: BRAND_PROFILE.shortLocation,
    locationMl: BRAND_PROFILE.shortLocationMl,
    tagline: 'Ornamental fish farm · Nooluvally, Thrissur, Kerala',
    logoPath: '/assets/logo-192.webp',
    bettaFallbackImage: '/assets/betta-still-1200.webp',
    fullAddress: BRAND_PROFILE.location,
    fullAddressMl: BRAND_PROFILE.locationMl,
    openingHours: '',
    founderName: '',
    aboutParagraph: '',
    sellsList: ['guppies', 'platies', 'bettas', 'cichlids', 'freshwater shrimp (red cherry, blue, mixed)', 'crayfish', 'aquarium supplies'],
    shippingDetails: '',
    typicalReplyTime: '',
    websiteBy: 'VESSA Technologies',
    websiteByUrl: 'https://vessatech.in',
    createdBy: 'Website designed by VESSA Technologies',
    phoneDisplay: '+91 8129120437',
    instagramHandle: BRAND_PROFILE.instagramHandle,
  },
  defaultCopy: {
    aboutFallback: EN_COPY.aboutFallback,
    aboutFallbackMl: ML_COPY.aboutFallback,
    shippingStepFallback: EN_COPY.shippingStepFallback,
    shippingStepFallbackMl: ML_COPY.shippingStepFallback,
    priceFallback: EN_COPY.priceFallback,
    priceFallbackMl: ML_COPY.priceFallback,
  },
  whatsapp: {
    displayNumber: '8129120437',
    internationalNumber: '918129120437',
    baseUrl: 'https://wa.me/918129120437',
    defaultMessage: "Hi Midhula Farm Hut, I'd like to enquire about today's available stock and prices.",
    heroOrderMessage: "Hi Midhula Farm Hut, I'd like to enquire about available ornamental fish, shrimp, and prices.",
    ctaOrderMessage: "Hi Midhula Farm Hut, I'd like to check what's available at the farm today.",
    bettaMessageTemplate: (c: string) => `Hi Midhula Farm Hut, I'm interested in a ${c} betta. Is it currently available?`,
    categoryMessageTemplate: (c: string) => `Hi Midhula Farm Hut, I'm interested in ${c}. Please share current availability and prices.`,
    notifyMessageTemplate: (p: string) => `Hi Midhula Farm Hut, please let me know when ${p} is available.`,
  },
  socials: {
    instagram: { url: BRAND_PROFILE.instagramUrl, handle: BRAND_PROFILE.instagramHandle },
    youtube: { url: BRAND_PROFILE.youtubeUrl },
    facebook: { url: BRAND_PROFILE.facebookUrl },
    googleMaps: { url: BRAND_PROFILE.mapsUrl },
  },
  whyMidhula: [
    { id: 'farm-direct', icon: 'sprout', title: 'Raised in Nooluvally', titleMl: 'നൂലുവള്ളിയിൽ വളർത്തിയവ', description: 'Ornamental fish, shrimp, and crayfish raised at our Thrissur farm', descriptionMl: 'തൃശ്ശൂർ നൂലുവള്ളിയിലെ ഫാമിൽ വളർത്തുന്ന അലങ്കാര മത്സ്യങ്ങളും ചെമ്മീനും ക്രേഫിഷും' },
    { id: 'direct-whatsapp', icon: 'message', title: 'Confirm Before Payment', titleMl: 'സ്റ്റോക്ക് ഉറപ്പാക്കിയ ശേഷം പെയ്മെന്റ്', description: 'No online checkout — confirm live availability, sizing, and pricing directly on WhatsApp.', descriptionMl: 'വെബ്സൈറ്റിൽ പെയ്മെന്റ് ഇല്ല — സ്റ്റോക്കും വിലയും വാട്സ്ആപ്പിൽ നേരിട്ട് ഉറപ്പാക്കാം' },
    { id: 'careful-packing', icon: 'droplets', title: 'Pickup & Dispatch Options', titleMl: 'പിക്ക്-അപ്പ് & ഡെലിവറി വിവരങ്ങൾ', description: 'Share your city or PIN code on WhatsApp to confirm farm pickup or available delivery routes.', descriptionMl: 'ഫാം പിക്ക്-അപ്പ് അല്ലെങ്കിൽ നിങ്ങളുടെ സ്ഥലത്തേക്കുള്ള ഡെലിവറി സൗകര്യം വാട്സ്ആപ്പിൽ ഉറപ്പാക്കാം' },
    { id: 'transparent-updates', icon: 'eye', title: 'Real Tank Footage', titleMl: 'ഫാമിലെ യഥാർത്ഥ ദൃശ്യങ്ങൾ', description: 'Watch real ponds, shrimp colonies, and breeding rooms on our official YouTube channel.', descriptionMl: 'ഞങ്ങളുടെ കുളങ്ങളും ചെമ്മീൻ ടാങ്കുകളും ഔദ്യോഗിക യൂട്യൂബ് ചാനലിൽ നേരിട്ട് കാണാം' },
  ] as WhyMidhulaCard[],
  shippingAndTerms: [
    { id: 'stock-confirmation', title: 'Direct Stock Confirmation', titleMl: 'സ്റ്റോക്ക് സ്ഥിരീകരണം', description: 'No payment is collected on this website. Current availability, sizing, and pricing are confirmed directly on WhatsApp.', descriptionMl: 'ഈ വെബ്സൈറ്റിൽ പെയ്മെന്റ് സ്വീകരിക്കുന്നില്ല — നിലവിലെ സ്റ്റോക്കും വിലയും വാട്സ്ആപ്പിലൂടെ നേരിട്ട് സ്ഥിരീകരിക്കും' },
    { id: 'coverage-dispatch', title: 'Pickup & Route Confirmation', titleMl: 'പിക്ക്-അപ്പ് & ഡെലിവറി', description: 'Share your city or PIN code when enquiring on WhatsApp so we can confirm farm pickup timing or serviceable transport routes.', descriptionMl: 'വാട്സ്ആപ്പിൽ അന്വേഷിക്കുമ്പോൾ നിങ്ങളുടെ സ്ഥലവും പിൻകോഡും പങ്കുവെക്കുക; ലഭ്യമായ ഡെലിവറി മാർഗ്ഗം അറിയിക്കാം' },
    { id: 'packing-standard', title: 'Live Transport Details', titleMl: 'പാക്കിംഗ് വിവരങ്ങൾ', description: 'Packing format, dispatch schedule, and any applicable terms are confirmed directly by the farm before you pay.', descriptionMl: 'പാക്കിംഗ് രീതിയും അയയ്ക്കുന്ന ദിവസവും നിബന്ധനകളും പെയ്മെന്റിന് മുമ്പ് ഫാമിൽ നിന്ന് നേരിട്ട് അറിയിക്കും' },
    { id: 'farm-visits', title: 'Visiting Nooluvally', titleMl: 'ഫാം സന്ദർശനം', description: 'Planning a visit to Nooluvally, Chembuchira, Thrissur? Message us on WhatsApp beforehand to confirm visiting hours.', descriptionMl: 'നൂലുവള്ളിയിലെ ഫാം സന്ദർശിക്കുന്നതിന് മുമ്പ് വാട്സ്ആപ്പിൽ മെസ്സേജ് അയച്ച് സമയം ഉറപ്പാക്കുക' },
  ] as TrustPolicyItem[],
  faqs: [
    { id: 'faq-how-order', question: 'How do I place an enquiry with Midhula Farm Hut?', questionMl: 'Midhula Farm Hut-ൽ എങ്ങനെ അന്വേഷണം അയയ്ക്കാം?', answer: 'Add the varieties you want to your enquiry cart and tap "Open WhatsApp Draft". No payment is taken on the website—availability, pricing, and pickup or transport options are confirmed directly on WhatsApp.', answerMl: 'ഇഷ്ടമുള്ള മത്സ്യങ്ങൾ എൻക്വയറി ലിസ്റ്റിലേക്ക് ചേർത്ത് "വാട്സ്ആപ്പ് ഡ്രാഫ്റ്റ് തുറക്കുക" ക്ലിക്ക് ചെയ്യുക. വെബ്സൈറ്റിൽ പെയ്മെന്റ് ഇല്ല—സ്റ്റോക്കും വിലയും വാട്സ്ആപ്പിൽ നേരിട്ട് ഉറപ്പാക്കാം.' },
    { id: 'faq-payment', question: 'Is payment collected on this website?', questionMl: 'വെബ്സൈറ്റിൽ പെയ്മെന്റ് ചെയ്യണോ?', answer: 'No. Any payment details are shared directly on WhatsApp only after we confirm current availability and final pricing with you.', answerMl: 'ഇല്ല. നിലവിലെ ലഭ്യതയും വിലയും ഉറപ്പാക്കിയ ശേഷം മാത്രം വാട്സ്ആപ്പിലൂടെ പെയ്മെന്റ് വിവരങ്ങൾ നൽകുന്നതാണ്.' },
    { id: 'faq-delivery', question: 'How do I check delivery or farm pickup?', questionMl: 'ഡെലിവറി അല്ലെങ്കിൽ ഫാം പിക്ക്-അപ്പ് എങ്ങനെ അറിയാം?', answer: 'Include your city or PIN code in your WhatsApp enquiry. We will confirm farm pickup availability in Nooluvally or serviceable delivery routes for your area.', answerMl: 'വാട്സ്ആപ്പ് സന്ദേശത്തിൽ നിങ്ങളുടെ സ്ഥലവും പിൻകോഡും നൽകുക. നൂലുവള്ളിയിലെ പിക്ക്-അപ്പ് സമയമോ ഡെലിവറി സൗകര്യമോ ഞങ്ങൾ അറിയിക്കും.' },
    { id: 'faq-visit-wholesale', question: 'Can I visit the farm or send wholesale shop enquiries?', questionMl: 'ഫാം സന്ദർശിക്കാനോ ഹോൾസെയിൽ അന്വേഷണം അയയ്ക്കാനോ കഴിയുമോ?', answer: 'Yes—message us on WhatsApp before visiting Nooluvally, Thrissur to confirm hours. Aquarium shops and bulk buyers can prepare a wholesale draft using the form below.', answerMl: 'അതെ—നൂലുവള്ളിയിലെ ഫാം സന്ദർശിക്കുന്നതിന് മുമ്പ് വാട്സ്ആപ്പിൽ സമയം ഉറപ്പാക്കുക. അക്വേറിയം ഷോപ്പുകൾക്കും ബൾക്ക് ആവശ്യക്കാർക്കും താഴെയുള്ള ഫോം ഉപയോഗിക്കാം.' },
  ] as FaqItem[],
  youtubeVideos: [
    {
      id: 'yt-1',
      title: 'Freshwater Shrimps — Nooluvally Tanks',
      titleMl: 'ശുദ്ധജല ചെമ്മീൻ — നൂലുവള്ളി ടാങ്കുകൾ',
      duration: 'Watch on YouTube',
      durationMl: 'യൂട്യൂബിൽ കാണുക',
      videoId: 'agBknv-08QI',
      thumbnail: 'https://i.ytimg.com/vi/agBknv-08QI/maxresdefault.jpg',
      caption: 'Freshwater ornamental shrimps straight from our Thrissur breeding tanks',
      captionMl: 'തൃശ്ശൂരിലെ ഞങ്ങളുടെ ടാങ്കുകളിൽ നിന്നുള്ള അലങ്കാര ചെമ്മീൻ ദൃശ്യങ്ങൾ',
      credit: 'Midhula Farm Hut · Official YouTube',
      creditMl: 'Midhula Farm Hut · ഔദ്യോഗിക യൂട്യൂബ്',
    },
    {
      id: 'yt-2',
      title: 'Fish Room Colour Showcase',
      titleMl: 'ഫിഷ് റൂം വർണ്ണക്കാഴ്ചകൾ',
      duration: 'Watch on YouTube',
      durationMl: 'യൂട്യൂബിൽ കാണുക',
      videoId: 'a1dv0iGx_yg',
      thumbnail: 'https://i.ytimg.com/vi/a1dv0iGx_yg/maxresdefault.jpg',
      caption: 'Up-close fish room showcase of vibrant colours and healthy fins',
      captionMl: 'ഫാമിലെ ഫിഷ് റൂമിൽ നിന്നുള്ള വർണ്ണാഭമായ അലങ്കാര മത്സ്യങ്ങൾ',
      credit: 'Midhula Farm Hut · Official YouTube',
      creditMl: 'Midhula Farm Hut · ഔദ്യോഗിക യൂട്യൂബ്',
    },
    {
      id: 'yt-3',
      title: 'Inside the Nooluvally Breeding Room',
      titleMl: 'നൂലുവള്ളി ബ്രീഡിംഗ് റൂമിലെ കാഴ്ചകൾ',
      duration: 'Watch on YouTube',
      durationMl: 'യൂട്യൂബിൽ കാണുക',
      videoId: '3r_X2H8XQ7o',
      thumbnail: 'https://i.ytimg.com/vi/3r_X2H8XQ7o/maxresdefault.jpg',
      caption: 'Inside our Nooluvally breeding room as newly hatched fry arrive',
      captionMl: 'നൂലുവള്ളിയിലെ ഞങ്ങളുടെ ബ്രീഡിംഗ് റൂമിൽ നിന്നുള്ള യഥാർത്ഥ ദൃശ്യങ്ങൾ',
      credit: 'Midhula Farm Hut · Official YouTube',
      creditMl: 'Midhula Farm Hut · ഔദ്യോഗിക യൂട്യൂബ്',
    },
    {
      id: 'yt-4',
      title: 'Farm-Conditioned Ornamental Stock',
      titleMl: 'ഫാമിൽ വളർത്തുന്ന അലങ്കാര മത്സ്യങ്ങൾ',
      duration: 'Watch on YouTube',
      durationMl: 'യൂട്യൂബിൽ കാണുക',
      videoId: 'oNBIx_zb_yw',
      thumbnail: 'https://i.ytimg.com/vi/oNBIx_zb_yw/maxresdefault.jpg',
      caption: 'Real tank footage of our active, farm-conditioned ornamental stock',
      captionMl: 'ആരോഗ്യത്തോടെ നീന്തുന്ന ഞങ്ങളുടെ അലങ്കാര മത്സ്യങ്ങളുടെ ടാങ്ക് വീഡിയോ',
      credit: 'Midhula Farm Hut · Official YouTube',
      creditMl: 'Midhula Farm Hut · ഔദ്യോഗിക യൂട്യൂബ്',
    },
  ] as YouTubeVideoItem[],
  // Ready slot for verified @midhula_farm_hut Instagram posts once uploaded by the owner
  instagramStoryPosts: [] as import('../types').InstagramPostItem[],
  marqueeSpecies: [
    { id: 'guppy', label: 'Guppy', labelMl: 'ഗപ്പി', image: '' },
    { id: 'platy', label: 'Platy', labelMl: 'പ്ലാറ്റി', image: '' },
    { id: 'betta', label: 'Betta', labelMl: 'ബെറ്റ', image: '' },
    { id: 'shrimp', label: 'Shrimp', labelMl: 'ചെമ്മീൻ', image: 'https://i.ytimg.com/vi/agBknv-08QI/maxresdefault.jpg' },
    { id: 'crayfish', label: 'Crayfish', labelMl: 'ക്രേഫിഷ്', image: '' },
    { id: 'cichlid', label: 'Cichlid', labelMl: 'സിക്ലിഡ്', image: 'https://i.ytimg.com/vi/HSs3koB9ecU/maxresdefault.jpg' },
  ] as MarqueeSpeciesItem[],
  categories: [
    cat('guppy', 'Guppy', 'ഗപ്പി', '', 'Ornamental guppy varieties at Midhula Farm Hut'),
    cat('platy', 'Platy', 'പ്ലാറ്റി', '', 'Freshwater platy varieties at Midhula Farm Hut'),
    cat('betta', 'Betta', 'ബെറ്റ', '', 'Ornamental betta varieties at Midhula Farm Hut', true),
    cat('shrimp', 'Shrimp', 'ചെമ്മീൻ', 'https://i.ytimg.com/vi/agBknv-08QI/maxresdefault.jpg', 'Freshwater dwarf shrimp at Midhula Farm Hut'),
    cat('crayfish', 'Crayfish', 'ക്രേഫിഷ്', '', 'Freshwater crayfish at Midhula Farm Hut', true),
    cat('cichlid', 'Cichlid', 'സിക്ലിഡ്', 'https://i.ytimg.com/vi/HSs3koB9ecU/maxresdefault.jpg', 'Ornamental cichlids at Midhula Farm Hut'),
    cat('supplies', 'Supplies', 'സപ്ലൈസ്', '', 'Aquarium supplies and fish food at Midhula Farm Hut', true, true),
  ],
  story: {
    facts: ['Nooluvally, Thrissur, Kerala', 'Verified YouTube & @midhula_farm_hut updates', 'Direct WhatsApp enquiry — no online checkout'],
    factsMl: ['നൂലുവള്ളി, തൃശ്ശൂർ, കേരളം', 'യൂട്യൂബ് & @midhula_farm_hut ഫാം അപ്ഡേറ്റുകൾ', 'നേരിട്ടുള്ള വാട്സ്ആപ്പ് അന്വേഷണം'],
    stickerLabel: 'Nooluvally, Thrissur',
  },
  orderSteps: [
    { id: 'pick', title: 'Select your varieties', titleMl: 'ഇനങ്ങൾ തിരഞ്ഞെടുക്കൂ', description: 'Browse varieties raised at Midhula Farm Hut and add your picks to the enquiry cart.', descriptionMl: 'Midhula Farm Hut-ലെ ഇനങ്ങൾ പരിശോധിച്ച് എൻക്വയറി ലിസ്റ്റിലേക്ക് ചേർക്കുക', icon: 'fish' as const },
    { id: 'confirm', title: 'Confirm on WhatsApp', titleMl: 'വാട്സ്ആപ്പിൽ ഉറപ്പാക്കൂ', description: 'Open your pre-filled WhatsApp draft to check live availability, sizing, and current pricing.', descriptionMl: 'തയ്യാറാക്കിയ വാട്സ്ആപ്പ് സന്ദേശം വഴി സ്റ്റോക്കും വിലയും നേരിട്ട് ഉറപ്പാക്കാം', icon: 'whatsapp' as const },
    { id: 'dispatch', title: 'Arrange pickup or dispatch', titleMl: 'പിക്ക്-അപ്പ് അല്ലെങ്കിൽ ഡെലിവറി', description: '', descriptionMl: '', icon: 'box' as const },
  ],
  galleryFilters: ['All', 'Fish', 'Shrimp', 'Crayfish', 'Farm', 'Shipping'] as const,
  galleryItems: [] as GalleryItem[],
  navLinks: [
    { id: 'products', label: 'Varieties', mlLabel: 'ഇനങ്ങൾ', href: '#products' },
    { id: 'story', label: 'Our Farm', mlLabel: 'ഞങ്ങളുടെ ഫാം', href: '#story' },
    { id: 'how', label: 'How to Order', mlLabel: 'ഓർഡർ വിധം', href: '#how' },
    { id: 'visit', label: 'Visit', mlLabel: 'സന്ദർശനം', href: '#visit' },
  ],
  translations: { en: EN_COPY.translations, ml: ML_COPY.translations } as Record<LanguageCode, Record<string, string>>,
};

export function isFilled(value: string | null | undefined): boolean {
  const trimmed = (value || '').trim();
  return Boolean(trimmed) && !trimmed.includes('[FILL') && !trimmed.includes('[CONFIRM');
}

export function getAboutCopy(lang: LanguageCode = 'en'): string {
  if (lang === 'en' && isFilled(siteConfig.business.aboutParagraph)) return siteConfig.business.aboutParagraph;
  return lang === 'ml' ? ML_COPY.aboutFallback : EN_COPY.aboutFallback;
}

export function getShippingStepCopy(lang: LanguageCode = 'en'): string {
  if (lang === 'en' && isFilled(siteConfig.business.shippingDetails)) return siteConfig.business.shippingDetails;
  return lang === 'ml' ? ML_COPY.shippingStepFallback : EN_COPY.shippingStepFallback;
}

export function getCategoryAccent(categoryId: string): string {
  return siteConfig.categories.find((c) => c.id === categoryId)?.accentGradient ?? 'linear-gradient(145deg, #1E1E20 0%, #0C0C0D 100%)';
}
