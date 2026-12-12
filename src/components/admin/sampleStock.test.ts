import assert from 'node:assert/strict';
import test from 'node:test';
import type { ProductItem } from '../../types';
import { DEFAULT_PRODUCTS, parseProductDoc, VALID_CATEGORIES, VALID_STOCK_STATUSES } from '../../utils/catalogData';
import { buildPrivateProductWriteData, buildPublicProductWriteData } from './hooks/adminKit';
import { SAMPLE_STOCK_ITEMS, seedSampleStockRows } from './sampleStock';

const EXPECTED_SAMPLES = [
  { slug: 'koi-galaxy-betta', name: 'Koi Galaxy Betta', category: 'betta', qty: 4, price: 450 },
  { slug: 'blue-moscow-guppy', name: 'Blue Moscow Guppy', category: 'guppy', qty: 12, price: 120 },
  { slug: 'sunburst-platy', name: 'Sunburst Platy', category: 'platy', qty: 7, price: 90 },
] as const;

function makeInMemoryCatalog() {
  const publicStore = new Map<string, Record<string, unknown>>();
  const privateStore = new Map<string, Record<string, unknown>>();
  const saveDraftProduct = async (draft: ProductItem) => {
    const pub = buildPublicProductWriteData(draft, 'owner-uid-1');
    const priv = buildPrivateProductWriteData(draft, 'owner-uid-1');
    if (publicStore.has(pub.slug)) throw new Error('An item with this URL slug already exists.');
    publicStore.set(pub.slug, { ...pub, createdAt: 1000, updatedAt: 1000 });
    privateStore.set(pub.slug, { ...priv, updatedAt: 1000 });
  };
  const fetchExistingProducts = async () =>
    Array.from(publicStore.entries()).map(([id, d]) => ({
      id,
      slug: String(d.slug || id),
      name: String(d.name || ''),
    }));
  return { publicStore, privateStore, saveDraftProduct, fetchExistingProducts };
}

test('blocks non-owner users before reading or writing Firestore', async () => {
  let fetched = false;
  let saved = false;
  await assert.rejects(
    () =>
      seedSampleStockRows({
        isOwner: false,
        fetchExistingProducts: async () => {
          fetched = true;
          return [];
        },
        saveDraftProduct: async () => {
          saved = true;
        },
      }),
    /Only the farm owner/i
  );
  assert.equal(fetched, false);
  assert.equal(saved, false);
});

test('creates all 3 hidden drafts on first run, persists on refresh, hides from storefront, and skips duplicates on second run', async () => {
  const { publicStore, privateStore, saveDraftProduct, fetchExistingProducts } = makeInMemoryCatalog();
  let catalogInitialized = false;

  const first = await seedSampleStockRows({
    isOwner: true,
    fetchExistingProducts,
    saveDraftProduct,
    markCatalogInitialized: async () => {
      catalogInitialized = true;
    },
  });

  assert.equal(first.addedCount, 3);
  assert.equal(first.skippedCount, 0);
  assert.equal(first.failedCount, 0);
  assert.equal(catalogInitialized, true);

  for (const exp of EXPECTED_SAMPLES) {
    const pub = publicStore.get(exp.slug);
    const priv = privateStore.get(exp.slug);
    assert.ok(pub && priv);
    assert.equal(pub.name, exp.name);
    assert.equal(pub.category, exp.category);
    assert.equal(pub.price, exp.price);
    assert.equal(pub.visible, false);
    assert.equal(pub.showQuantity, false);
    assert.equal(pub.quantity, null);
    assert.equal(priv.quantity, exp.qty);
  }

  const storefrontVisible = Array.from(publicStore.entries())
    .filter(([, d]) => d.visible === true)
    .map(([id, d]) => parseProductDoc({ id, data: () => d }, true))
    .filter((p): p is ProductItem => p !== null);
  assert.equal(storefrontVisible.length, 0);

  const adminReloaded = Array.from(publicStore.entries()).map(([id, d]) => {
    const parsed = parseProductDoc({ id, data: () => d }, false);
    assert.ok(parsed);
    const priv = privateStore.get(id);
    return { name: parsed.name, category: parsed.category, price: parsed.price, qty: priv?.quantity ?? parsed.quantity, visible: parsed.visible };
  });
  assert.deepEqual(
    adminReloaded,
    EXPECTED_SAMPLES.map((e) => ({ name: e.name, category: e.category, price: e.price, qty: e.qty, visible: false }))
  );

  const second = await seedSampleStockRows({ isOwner: true, fetchExistingProducts, saveDraftProduct });
  assert.equal(second.addedCount, 0);
  assert.equal(second.skippedCount, 3);
  assert.equal(second.failedCount, 0);
  assert.equal(publicStore.size, 3);
});

test('skips existing varieties by slug or name without changing price, quantity, or visibility', async () => {
  const base = { images: [], note: '', description: '', whatsappMessage: '' };
  const existingStore = new Map<string, ProductItem>([
    ['koi-galaxy-betta', { ...base, id: 'koi-galaxy-betta', slug: 'koi-galaxy-betta', name: 'Koi Galaxy Betta', category: 'betta', price: 700, stockStatus: 'low_stock', quantity: 2, showQuantity: true, visible: true, featuredRank: 1, addedOrder: 1 }],
    ['custom-blue-moscow', { ...base, id: 'custom-blue-moscow', slug: 'custom-blue-moscow', name: 'blue moscow guppy', category: 'guppy', price: 180, stockStatus: 'in_stock', quantity: 25, showQuantity: false, visible: true, featuredRank: 2, addedOrder: 2 }],
  ]);

  const result = await seedSampleStockRows({
    isOwner: true,
    fetchExistingProducts: async () => Array.from(existingStore.values()).map((p) => ({ id: p.id, slug: p.slug, name: p.name })),
    saveDraftProduct: async (draft) => { existingStore.set(draft.id, draft); },
  });

  assert.equal(result.addedCount, 1);
  assert.equal(result.skippedCount, 2);
  assert.equal(result.failedCount, 0);
  assert.deepEqual(result.rows.map((r) => [r.slug, r.status]), [
    ['koi-galaxy-betta', 'skipped'],
    ['blue-moscow-guppy', 'skipped'],
    ['sunburst-platy', 'added'],
  ]);
  assert.equal(existingStore.get('koi-galaxy-betta')!.price, 700);
  assert.equal(existingStore.get('koi-galaxy-betta')!.quantity, 2);
  assert.equal(existingStore.get('koi-galaxy-betta')!.visible, true);
  assert.equal(existingStore.get('custom-blue-moscow')!.price, 180);
  assert.equal(existingStore.get('custom-blue-moscow')!.quantity, 25);
  assert.equal(existingStore.get('custom-blue-moscow')!.visible, true);
  assert.equal(existingStore.get('sunburst-platy')!.price, 90);
  assert.equal(existingStore.get('sunburst-platy')!.quantity, 7);
  assert.equal(existingStore.get('sunburst-platy')!.visible, false);
});

test('reports added, skipped, and failed rows individually when a write fails', async () => {
  const result = await seedSampleStockRows({
    isOwner: true,
    fetchExistingProducts: async () => [{ id: 'koi-galaxy-betta', slug: 'koi-galaxy-betta', name: 'Koi Galaxy Betta' }],
    saveDraftProduct: async (draft) => {
      if (draft.slug === 'blue-moscow-guppy') throw new Error('Network unavailable');
    },
  });

  assert.equal(SAMPLE_STOCK_ITEMS.length, 3);
  assert.equal(result.addedCount, 1);
  assert.equal(result.skippedCount, 1);
  assert.equal(result.failedCount, 1);
  assert.deepEqual(
    result.rows.map((r) => ({ slug: r.slug, status: r.status })),
    [
      { slug: 'koi-galaxy-betta', status: 'skipped' },
      { slug: 'blue-moscow-guppy', status: 'failed' },
      { slug: 'sunburst-platy', status: 'added' },
    ]
  );
  assert.equal(result.rows[1].reason, 'Network unavailable');
});

test('demo varieties cover every category with unique slugs and valid Firestore public/private payloads', () => {
  assert.ok(DEFAULT_PRODUCTS.length >= 16);
  const slugs = new Set<string>();
  const categories = new Set<string>();
  for (const item of DEFAULT_PRODUCTS) {
    const pub = buildPublicProductWriteData(item, 'owner-uid-1');
    const priv = buildPrivateProductWriteData(item, 'owner-uid-1');
    assert.ok(!slugs.has(pub.slug), `Duplicate slug: ${pub.slug}`);
    slugs.add(pub.slug);
    categories.add(pub.category);
    assert.match(pub.slug, /^[a-z0-9-]{2,100}$/);
    assert.ok(pub.name.length >= 2 && pub.name.length <= 120);
    assert.ok(VALID_STOCK_STATUSES.includes(pub.stockStatus));
    assert.equal(pub.showQuantity, false);
    assert.equal(pub.quantity, null);
    assert.ok(typeof priv.quantity === 'number' && priv.quantity > 0);
  }
  for (const cat of VALID_CATEGORIES) {
    assert.ok(categories.has(cat), `Missing demo variety for category: ${cat}`);
  }
  assert.ok(!slugs.has('sunburst-platy'));
});
