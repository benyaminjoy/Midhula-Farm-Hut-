import { CategoryId, siteConfig } from '../../config/siteConfig';
import type { ProductItem } from '../../types';
import { deriveSmartStockStatus, sanitizeSlug } from '../../utils/catalogData';

export type SampleStockStatus = 'added' | 'skipped' | 'failed';

export interface SampleStockSpec {
  slug: string;
  name: string;
  nameMl: string;
  category: CategoryId;
  quantity: number;
  price: number;
  note: string;
  description: string;
}

export interface SampleStockRowResult {
  slug: string;
  name: string;
  category: CategoryId;
  quantity: number;
  price: number;
  status: SampleStockStatus;
  reason: string;
}

export interface SampleStockSummary {
  rows: SampleStockRowResult[];
  addedCount: number;
  skippedCount: number;
  failedCount: number;
}

export const SAMPLE_STOCK_ITEMS: readonly SampleStockSpec[] = [
  {
    slug: 'koi-galaxy-betta',
    name: 'Koi Galaxy Betta',
    nameMl: 'കോയി ഗാലക്സി ബെറ്റ',
    category: 'betta',
    quantity: 4,
    price: 450,
    note: 'Marbled koi-pattern betta sample draft',
    description:
      'Sample inventory draft for Koi Galaxy Betta raised at Midhula Farm Hut in Nooluvally, Thrissur.',
  },
  {
    slug: 'blue-moscow-guppy',
    name: 'Blue Moscow Guppy',
    nameMl: 'ബ്ലൂ മോസ്കോ ഗപ്പി',
    category: 'guppy',
    quantity: 12,
    price: 120,
    note: 'Solid deep-blue guppy sample draft',
    description:
      'Sample inventory draft for Blue Moscow Guppy raised at Midhula Farm Hut in Nooluvally, Thrissur.',
  },
  {
    slug: 'sunburst-platy',
    name: 'Sunburst Platy',
    nameMl: 'സൺബേഴ്സ്റ്റ് പ്ലാറ്റി',
    category: 'platy',
    quantity: 7,
    price: 90,
    note: 'Bright orange-gold platy sample draft',
    description:
      'Sample inventory draft for Sunburst Platy raised at Midhula Farm Hut in Nooluvally, Thrissur.',
  },
];

export type ExistingVarietyRef = Pick<ProductItem, 'id' | 'slug' | 'name'>;

export function hasExistingVariety(
  existing: readonly ExistingVarietyRef[],
  spec: SampleStockSpec
): boolean {
  const targetSlug = sanitizeSlug(spec.slug);
  const targetName = spec.name.trim().toLowerCase();
  return existing.some(
    (item) =>
      sanitizeSlug(item.id || '') === targetSlug ||
      sanitizeSlug(item.slug || '') === targetSlug ||
      item.name.trim().toLowerCase() === targetName
  );
}

export function buildSampleDraftProduct(
  spec: SampleStockSpec,
  featuredRank: number,
  addedOrder: number
): ProductItem {
  const slug = sanitizeSlug(spec.slug);
  return {
    id: slug,
    slug,
    name: spec.name,
    nameMl: spec.nameMl,
    category: spec.category,
    images: [],
    note: spec.note,
    description: spec.description,
    price: spec.price,
    stockStatus: deriveSmartStockStatus(spec.quantity, 'in_stock', false),
    quantity: spec.quantity,
    showQuantity: false,
    manualStockOverride: false,
    visible: false,
    featured: false,
    featuredRank,
    addedOrder,
    whatsappMessage: `Hi ${siteConfig.business.name}, I'd like to ask about ${spec.name} availability and price.`,
  };
}

function isAlreadyExistsError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err || '')).toLowerCase();
  return msg.includes('already exists') || msg.includes('already-exists');
}

function buildRowResult(
  spec: SampleStockSpec,
  status: SampleStockStatus,
  reason: string
): SampleStockRowResult {
  return {
    slug: spec.slug,
    name: spec.name,
    category: spec.category,
    quantity: spec.quantity,
    price: spec.price,
    status,
    reason,
  };
}

export interface SeedSampleStockDeps {
  isOwner: boolean;
  fetchExistingProducts: () => Promise<ExistingVarietyRef[]>;
  saveDraftProduct: (product: ProductItem) => Promise<void>;
  markCatalogInitialized?: () => Promise<void>;
}

export async function seedSampleStockRows(
  deps: SeedSampleStockDeps
): Promise<SampleStockSummary> {
  if (!deps.isOwner) {
    throw new Error('Only the farm owner can add sample stock');
  }

  const known = [...(await deps.fetchExistingProducts())];
  const rows: SampleStockRowResult[] = [];
  const baseOrder = Date.now();

  for (let idx = 0; idx < SAMPLE_STOCK_ITEMS.length; idx += 1) {
    const spec = SAMPLE_STOCK_ITEMS[idx];
    if (hasExistingVariety(known, spec)) {
      rows.push(buildRowResult(spec, 'skipped', 'Already exists — kept price, quantity, and visibility'));
      continue;
    }

    const draft = buildSampleDraftProduct(spec, known.length + 1, baseOrder + idx);
    try {
      await deps.saveDraftProduct(draft);
      known.push({ id: draft.id, slug: draft.slug, name: draft.name });
      rows.push(buildRowResult(spec, 'added', 'Saved as hidden draft'));
    } catch (err) {
      if (isAlreadyExistsError(err)) {
        rows.push(buildRowResult(spec, 'skipped', 'Already exists — kept price, quantity, and visibility'));
      } else {
        const message = err instanceof Error ? err.message : 'Could not save draft';
        rows.push(buildRowResult(spec, 'failed', message));
      }
    }
  }

  const addedCount = rows.filter((r) => r.status === 'added').length;
  const skippedCount = rows.filter((r) => r.status === 'skipped').length;
  const failedCount = rows.filter((r) => r.status === 'failed').length;

  if (addedCount > 0 && deps.markCatalogInitialized) {
    await deps.markCatalogInitialized();
  }

  return { rows, addedCount, skippedCount, failedCount };
}
