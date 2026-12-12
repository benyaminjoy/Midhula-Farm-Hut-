import type { Timestamp } from 'firebase/firestore';

export type CategoryId =
  | 'guppy'
  | 'platy'
  | 'betta'
  | 'shrimp'
  | 'crayfish'
  | 'cichlid'
  | 'supplies';

export type LanguageCode = 'en' | 'ml';
export type StockStatus = 'in_stock' | 'low_stock' | 'out_of_stock' | 'pre_order';

export interface ProductItem {
  id: string;
  slug: string;
  name: string;
  nameMl?: string;
  category: string;
  images: string[];
  mediaCredit?: string;
  mediaCreditMl?: string;
  note: string;
  noteMl?: string;
  description: string;
  descriptionMl?: string;
  price: number | null;
  stockStatus: StockStatus;
  quantity?: number | null;
  showQuantity?: boolean;
  manualStockOverride?: boolean;
  visible?: boolean;
  featured?: boolean;
  featuredRank: number;
  addedOrder: number;
  whatsappMessage: string;
  updatedBy?: string;
  updatedAt?: number | null;
  createdAt?: number | null;
}

export interface CartItem {
  productId: string;
  name: string;
  category: string;
  image: string;
  price: number | null;
  quantity: number;
  maxQuantity?: number | null;
  note: string;
}

export interface FlyToCartEvent {
  id: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
}

export interface LiveSiteSettings {
  catalogInitialized: boolean;
  announcementEnabled?: boolean;
  announcementText?: string;
  announcementCtaLabel?: string;
  announcementEndDate?: string;
  fullAddress: string;
  openingHours: string;
  aboutParagraph: string;
  shippingDetails: string;
  typicalReplyTime: string;
  whatsappNumber: string;
  youtubeUrl: string;
  facebookUrl: string;
  instagramUrl?: string;
  mapsUrl: string;
  heroLine1: string;
  heroLine2: string;
  heroLine3: string;
}

export interface CategoryItem {
  id: CategoryId;
  label: string;
  labelMl: string;
  shortLabel: string;
  image: string;
  alt: string;
  accentGradient: string;
  wide?: boolean;
}

export interface GalleryItem {
  id: string;
  category: 'Fish' | 'Shrimp' | 'Crayfish' | 'Farm' | 'Shipping';
  caption: string;
  image: string;
  aspect: '1:1' | '4:5' | '3:4' | '16:9';
  width: number;
  height: number;
}

export interface WhyMidhulaCard {
  id: string;
  icon: 'droplets' | 'message' | 'eye' | 'sprout';
  title: string;
  titleMl: string;
  description: string;
  descriptionMl: string;
}

export interface TrustPolicyItem {
  id: string;
  title: string;
  titleMl: string;
  description: string;
  descriptionMl: string;
}

export interface FaqItem {
  id: string;
  question: string;
  questionMl: string;
  answer: string;
  answerMl: string;
}

export interface YouTubeVideoItem {
  id: string;
  title: string;
  titleMl?: string;
  duration: string;
  durationMl?: string;
  videoId: string | null;
  thumbnail: string;
  caption: string;
  captionMl?: string;
  credit?: string;
  creditMl?: string;
}

export interface InstagramPostItem {
  id: string;
  postUrl: string;
  image: string;
  caption: string;
  captionMl?: string;
  creditHandle: string;
  postedDate?: string;
}

export interface MarqueeSpeciesItem {
  id: CategoryId;
  label: string;
  labelMl: string;
  image: string;
}

export interface AdminUserRecord {
  uid: string;
  email: string;
  name: string;
  addedBy: string;
  createdAt?: Timestamp | null;
}

export interface AdminInviteRecord {
  email: string;
  name: string;
  invitedBy: string;
  createdAt?: Timestamp | null;
}

export type ActivityAction =
  | 'created'
  | 'updated'
  | 'deleted'
  | 'restored'
  | 'stock_changed'
  | 'visibility_changed'
  | 'reordered'
  | 'duplicated'
  | 'settings_updated'
  | 'catalog_seeded';

export interface ActivityRecord {
  id: string;
  productId: string;
  productName: string;
  action: ActivityAction;
  actorEmail: string;
  details: string;
  createdAt?: number | null;
}
