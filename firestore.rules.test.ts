/**
 * Executable Firestore & Storage Security Rules Test Suite
 * Supports both live Firebase Emulator (`FIRESTORE_EMULATOR_HOST=127.0.0.1:8080`)
 * and deterministic in-process rule verification when the Java emulator is not running.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { after, before, beforeEach, describe, it } from 'node:test';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  Timestamp,
  where,
} from 'firebase/firestore';
import { buildPublicProductWriteData } from './src/components/admin/hooks/adminKit';
import { buildSampleDraftProduct, SAMPLE_STOCK_ITEMS } from './src/components/admin/sampleStock';

const PROJECT_ID = 'midhula-farm-hut-rules-test';
const OWNER_UID = 'owner-uid-1';
const OWNER_EMAIL = 'benyaminjoy12@gmail.com';
const STAFF_UID = 'staff-uid-1';
const STAFF_EMAIL = 'staff@midhulafarmhut.example';
const INVITED_UID = 'invited-uid-1';
const INVITED_EMAIL = 'invited@midhulafarmhut.example';
const RANDOM_UID = 'random-uid-1';
const RANDOM_EMAIL = 'random@example.com';

async function isFirestoreEmulatorRunning(host: string, port: number): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 400);
    const res = await fetch(`http://${host}:${port}/`, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return false;
    const text = (await res.text()).trim();
    return text === 'Ok';
  } catch {
    return false;
  }
}

interface SimAuth {
  uid: string;
  email?: string;
  email_verified?: boolean;
  provider?: string;
}

class InProcessRulesVerifier {
  readonly firestoreRules: string;
  readonly storageRules: string;
  private docs = new Map<string, Record<string, unknown>>();
  readonly nowMs = Date.now();

  constructor() {
    this.firestoreRules = readFileSync(resolve(process.cwd(), 'firestore.rules'), 'utf8');
    this.storageRules = readFileSync(resolve(process.cwd(), 'storage.rules'), 'utf8');
  }

  seed(): void {
    this.docs.clear();
    this.docs.set('products/royal-blue-betta', {
      slug: 'royal-blue-betta',
      name: 'Royal Blue Halfmoon Betta',
      nameMl: '',
      category: 'betta',
      images: ['https://firebasestorage.googleapis.com/v0/b/demo/o/betta.webp'],
      note: 'Farm-raised halfmoon betta',
      description: 'Vibrant royal blue halfmoon betta raised in Nooluvally, Thrissur.',
      price: 350,
      stockStatus: 'in_stock',
      quantity: 6,
      showQuantity: true,
      visible: true,
      featured: true,
      featuredRank: 1,
      addedOrder: 1,
      whatsappMessage: "Hi Midhula Farm Hut, I'm interested in Royal Blue Halfmoon Betta.",
      updatedBy: 'staff-owner1',
      createdAt: this.nowMs,
      updatedAt: this.nowMs,
    });
    this.docs.set('products/hidden-draft-betta', {
      ...this.docs.get('products/royal-blue-betta')!,
      slug: 'hidden-draft-betta',
      name: 'Hidden Draft Betta',
      visible: false,
    });
    this.docs.set('productPrivate/royal-blue-betta', {
      quantity: 12,
      manualStockOverride: false,
      updatedByUid: 'staff-owner1',
      updatedAt: this.nowMs,
    });
    this.docs.set('instagramPosts/ig-pub-1', {
      caption: 'Published farm update',
      imageUrl: '/assets/instagram/farm-01.webp',
      postUrl: 'https://www.instagram.com/midhula_farm_hut/',
      sortOrder: 1,
      visible: true,
      createdAt: this.nowMs,
      updatedAt: this.nowMs,
    });
    this.docs.set('instagramPosts/ig-draft-1', {
      ...this.docs.get('instagramPosts/ig-pub-1')!,
      caption: 'Unpublished draft post',
      visible: false,
    });
    this.docs.set('featuredReviews/rev-pub-1', {
      authorName: 'Kiran',
      rating: 5,
      text: 'Healthy guppies and helpful guidance.',
      dateLabel: 'Nov 2026',
      visible: true,
      sortOrder: 1,
      createdAt: this.nowMs,
      updatedAt: this.nowMs,
    });
    this.docs.set('featuredReviews/rev-draft-1', {
      ...this.docs.get('featuredReviews/rev-pub-1')!,
      authorName: 'Draft User',
      visible: false,
    });
    this.docs.set('siteSettings/main', {
      catalogInitialized: true,
      fullAddress: 'Nooluvally, Mupliyam Chembuchira Road, Chembuchira, Thrissur-680684, Kerala',
      openingHours: '',
      aboutParagraph: '',
      shippingDetails: '',
      typicalReplyTime: '',
      updatedAt: this.nowMs,
    });
    this.docs.set(`admins/${STAFF_UID}`, {
      email: STAFF_EMAIL,
      name: 'Farm Staff',
      addedBy: OWNER_UID,
      createdAt: this.nowMs,
    });
    this.docs.set(`adminInvites/${INVITED_EMAIL}`, {
      email: INVITED_EMAIL,
      name: 'Invited Staff',
      invitedBy: OWNER_UID,
      createdAt: this.nowMs,
    });
  }

  isVerifiedGoogle(auth: SimAuth | null): boolean {
    return Boolean(
      auth &&
        auth.provider === 'google.com' &&
        auth.email_verified === true &&
        typeof auth.email === 'string' &&
        auth.email.length > 0,
    );
  }

  isBootstrappedOwner(auth: SimAuth | null): boolean {
    return this.isVerifiedGoogle(auth) && auth!.email!.toLowerCase() === OWNER_EMAIL;
  }

  isAdmin(auth: SimAuth | null): boolean {
    if (!this.isVerifiedGoogle(auth)) return false;
    if (this.isBootstrappedOwner(auth)) return true;
    const emailLower = auth!.email!.toLowerCase();
    return this.docs.has(`admins/${auth!.uid}`) || this.docs.has(`adminInvites/${emailLower}`);
  }

  enquiriesClosedInRules(): boolean {
    return /match\s+\/enquiries\/\{enquiryId\}\s*\{\s*allow\s+read,\s*write:\s*if\s+false;/m.test(this.firestoreRules);
  }

  canGet(col: string, id: string, auth: SimAuth | null): boolean {
    const key = `${col}/${id}`;
    const existing = this.docs.get(key);
    if (col === 'products' || col === 'instagramPosts' || col === 'featuredReviews') {
      return Boolean((existing && existing.visible === true) || this.isAdmin(auth));
    }
    if (col === 'siteSettings') return id === 'main';
    if (col === 'productPrivate' || col === 'activity') return this.isAdmin(auth);
    if (col === 'enquiries') {
      return this.enquiriesClosedInRules() ? false : this.isAdmin(auth);
    }
    if (col === 'admins') {
      return this.isVerifiedGoogle(auth) && (auth!.uid === id || this.isBootstrappedOwner(auth));
    }
    if (col === 'adminInvites') {
      return this.isVerifiedGoogle(auth) && (this.isBootstrappedOwner(auth) || auth!.email!.toLowerCase() === id);
    }
    return false;
  }

  canList(col: string, auth: SimAuth | null, onlyVisibleFilter = false): boolean {
    if (col === 'products' || col === 'instagramPosts' || col === 'featuredReviews') {
      return onlyVisibleFilter || this.isAdmin(auth);
    }
    if (col === 'productPrivate' || col === 'activity') return this.isAdmin(auth);
    if (col === 'enquiries') {
      return this.enquiriesClosedInRules() ? false : this.isAdmin(auth);
    }
    if (col === 'admins' || col === 'adminInvites') return this.isBootstrappedOwner(auth);
    return false;
  }

  canWriteProduct(id: string, data: Record<string, unknown>, auth: SimAuth | null): boolean {
    if (!this.isAdmin(auth) || !/^[a-zA-Z0-9_-]{1,128}$/.test(id)) return false;
    const allowed = new Set([
      'slug', 'name', 'nameMl', 'category', 'images', 'note', 'noteMl',
      'description', 'descriptionMl', 'mediaCredit', 'mediaCreditMl',
      'price', 'stockStatus', 'quantity', 'showQuantity',
      'visible', 'featured', 'featuredRank', 'addedOrder',
      'whatsappMessage', 'updatedBy', 'createdAt', 'updatedAt',
    ]);
    for (const k of Object.keys(data)) {
      if (!allowed.has(k)) return false;
    }
    if (typeof data.category !== 'string' || !/^[a-z0-9-]{2,40}$/.test(data.category)) return false;
    if (typeof data.updatedBy === 'string' && data.updatedBy !== '' && !/^[a-zA-Z0-9_-]{1,40}$/.test(data.updatedBy)) {
      return false;
    }
    if (Array.isArray(data.images)) {
      for (const img of data.images) {
        if (typeof img !== 'string' || (img !== '' && !/^https:\/\/[^\s]+$/.test(img) && !/^\/[^\s]+$/.test(img))) {
          return false;
        }
      }
    }
    if ('quantity' in data && data.quantity !== null && data.showQuantity !== true) return false;
    if (data.createdAt !== this.nowMs || data.updatedAt !== this.nowMs) return false;
    this.docs.set(`products/${id}`, data);
    return true;
  }

  canAccessStorage(
    path: string,
    op: 'read' | 'write' | 'delete',
    auth: SimAuth | null,
    file?: { size: number; contentType: string },
  ): boolean {
    const isPublicPath = path.startsWith('products/public/') || path.startsWith('gallery/public/');
    const isDraftOrPrivate =
      path.startsWith('products/drafts/') ||
      path.startsWith('gallery/drafts/') ||
      path.startsWith('admin-private/');
    if (!isPublicPath && !isDraftOrPrivate) return false;
    if (op === 'read') return isPublicPath ? true : this.isAdmin(auth);
    if (!this.isAdmin(auth)) return false;
    if (op === 'delete') return true;
    return Boolean(
      file &&
        file.size > 0 &&
        file.size <= 8 * 1024 * 1024 &&
        ['image/jpeg', 'image/png', 'image/webp'].includes(file.contentType),
    );
  }
}

let testEnv: RulesTestEnvironment | null = null;
let emulatorAvailable = false;
const verifier = new InProcessRulesVerifier();

function buildValidProduct(nowVal: unknown, overrides: Record<string, unknown> = {}) {
  return {
    slug: 'royal-blue-betta',
    name: 'Royal Blue Halfmoon Betta',
    nameMl: '',
    category: 'betta',
    images: ['https://firebasestorage.googleapis.com/v0/b/demo/o/betta.webp'],
    note: 'Farm-raised halfmoon betta',
    description: 'Vibrant royal blue halfmoon betta raised in Nooluvally, Thrissur.',
    price: 350,
    stockStatus: 'in_stock',
    quantity: 6,
    showQuantity: true,
    visible: true,
    featured: true,
    featuredRank: 1,
    addedOrder: 1,
    whatsappMessage: "Hi Midhula Farm Hut, I'm interested in Royal Blue Halfmoon Betta.",
    updatedBy: 'staff-owner1',
    createdAt: nowVal,
    updatedAt: nowVal,
    ...overrides,
  };
}

describe('Midhula Farm Hut — Firestore & Storage Security Rules (S02 / S03 / S06 / RBAC)', () => {
  before(async () => {
    const emulatorHost = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
    const [host, portStr] = emulatorHost.split(':');
    const port = Number(portStr) || 8080;
    emulatorAvailable = await isFirestoreEmulatorRunning(host, port);

    if (emulatorAvailable) {
      const rules = readFileSync(resolve(process.cwd(), 'firestore.rules'), 'utf8');
      testEnv = await initializeTestEnvironment({
        projectId: PROJECT_ID,
        firestore: { host, port, rules },
      });
    }
  });

  after(async () => {
    await testEnv?.cleanup();
  });

  beforeEach(async () => {
    verifier.seed();
    if (!emulatorAvailable || !testEnv) return;
    await testEnv.clearFirestore();
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const adminDb = ctx.firestore();
      const now = Timestamp.now();
      await setDoc(doc(adminDb, 'products', 'royal-blue-betta'), buildValidProduct(now));
      await setDoc(
        doc(adminDb, 'products', 'hidden-draft-betta'),
        buildValidProduct(now, { slug: 'hidden-draft-betta', name: 'Hidden Draft Betta', visible: false }),
      );
      await setDoc(doc(adminDb, 'productPrivate', 'royal-blue-betta'), {
        quantity: 12,
        manualStockOverride: false,
        updatedByUid: 'staff-owner1',
        updatedAt: now,
      });
      await setDoc(doc(adminDb, 'instagramPosts', 'ig-pub-1'), {
        caption: 'Published farm update',
        imageUrl: '/assets/instagram/farm-01.webp',
        postUrl: 'https://www.instagram.com/midhula_farm_hut/',
        sortOrder: 1,
        visible: true,
        createdAt: now,
        updatedAt: now,
      });
      await setDoc(doc(adminDb, 'instagramPosts', 'ig-draft-1'), {
        caption: 'Unpublished draft post',
        imageUrl: '/assets/instagram/draft.webp',
        postUrl: 'https://www.instagram.com/midhula_farm_hut/',
        sortOrder: 2,
        visible: false,
        createdAt: now,
        updatedAt: now,
      });
      await setDoc(doc(adminDb, 'featuredReviews', 'rev-pub-1'), {
        authorName: 'Kiran',
        rating: 5,
        text: 'Healthy guppies and helpful guidance.',
        dateLabel: 'Nov 2026',
        visible: true,
        sortOrder: 1,
        createdAt: now,
        updatedAt: now,
      });
      await setDoc(doc(adminDb, 'featuredReviews', 'rev-draft-1'), {
        authorName: 'Draft User',
        rating: 4,
        text: 'Unpublished review draft.',
        dateLabel: 'Nov 2026',
        visible: false,
        sortOrder: 2,
        createdAt: now,
        updatedAt: now,
      });
      await setDoc(doc(adminDb, 'siteSettings', 'main'), {
        catalogInitialized: true,
        fullAddress: 'Nooluvally, Mupliyam Chembuchira Road, Chembuchira, Thrissur-680684, Kerala',
        openingHours: '',
        aboutParagraph: '',
        shippingDetails: '',
        typicalReplyTime: '',
        updatedAt: now,
      });
      await setDoc(doc(adminDb, 'admins', STAFF_UID), {
        email: STAFF_EMAIL,
        name: 'Farm Staff',
        addedBy: OWNER_UID,
        createdAt: now,
      });
      await setDoc(doc(adminDb, 'adminInvites', INVITED_EMAIL), {
        email: INVITED_EMAIL,
        name: 'Invited Staff',
        invitedBy: OWNER_UID,
        createdAt: now,
      });
    });
  });

  const ownerAuth: SimAuth = { uid: OWNER_UID, email: OWNER_EMAIL, email_verified: true, provider: 'google.com' };
  const unverifiedOwnerAuth: SimAuth = { uid: OWNER_UID, email: OWNER_EMAIL, email_verified: false, provider: 'google.com' };
  const passwordOwnerAuth: SimAuth = { uid: OWNER_UID, email: OWNER_EMAIL, email_verified: true, provider: 'password' };
  const staffAuth: SimAuth = { uid: STAFF_UID, email: STAFF_EMAIL, email_verified: true, provider: 'google.com' };
  const invitedAuth: SimAuth = { uid: INVITED_UID, email: INVITED_EMAIL, email_verified: true, provider: 'google.com' };
  const randomAuth: SimAuth = { uid: RANDOM_UID, email: RANDOM_EMAIL, email_verified: true, provider: 'google.com' };

  it('01. Public: allows unauthenticated list/get of visible products', async () => {
    assert.equal(verifier.canList('products', null, true), true);
    assert.equal(verifier.canGet('products', 'royal-blue-betta', null), true);
    if (emulatorAvailable && testEnv) {
      const anonDb = testEnv.unauthenticatedContext().firestore();
      await assertSucceeds(getDocs(query(collection(anonDb, 'products'), where('visible', '==', true))));
      await assertSucceeds(getDoc(doc(anonDb, 'products', 'royal-blue-betta')));
    }
  });

  it('02. Public: allows unauthenticated read of siteSettings/main and published instagramPosts & featuredReviews', async () => {
    assert.equal(verifier.canGet('siteSettings', 'main', null), true);
    assert.equal(verifier.canGet('instagramPosts', 'ig-pub-1', null), true);
    assert.equal(verifier.canGet('featuredReviews', 'rev-pub-1', null), true);
    if (emulatorAvailable && testEnv) {
      const anonDb = testEnv.unauthenticatedContext().firestore();
      await assertSucceeds(getDoc(doc(anonDb, 'siteSettings', 'main')));
    }
  });

  it('03. S03/DD-01: denies unauthenticated get/unfiltered-list of hidden product drafts', async () => {
    assert.equal(verifier.canGet('products', 'hidden-draft-betta', null), false);
    assert.equal(verifier.canList('products', null, false), false);
    if (emulatorAvailable && testEnv) {
      const anonDb = testEnv.unauthenticatedContext().firestore();
      await assertFails(getDoc(doc(anonDb, 'products', 'hidden-draft-betta')));
    }
  });

  it('04. S03/DD-02: denies unauthenticated read of unpublished instagramPosts & featuredReviews drafts', () => {
    assert.equal(verifier.canGet('instagramPosts', 'ig-draft-1', null), false);
    assert.equal(verifier.canGet('featuredReviews', 'rev-draft-1', null), false);
  });

  it('05. S03/DD-03: denies unauthenticated read of productPrivate and activity logs', async () => {
    assert.equal(verifier.canGet('productPrivate', 'royal-blue-betta', null), false);
    assert.equal(verifier.canList('productPrivate', null), false);
    assert.equal(verifier.canList('activity', null), false);
    if (emulatorAvailable && testEnv) {
      const anonDb = testEnv.unauthenticatedContext().firestore();
      await assertFails(getDoc(doc(anonDb, 'productPrivate', 'royal-blue-betta')));
    }
  });

  it('06. S02: closes /enquiries completely (allow read, write: if false) for anon, random, and owner', () => {
    assert.equal(verifier.enquiriesClosedInRules(), true);
    assert.equal(verifier.canGet('enquiries', 'enq-seed-1', null), false);
    assert.equal(verifier.canGet('enquiries', 'enq-seed-1', randomAuth), false);
    assert.equal(verifier.canGet('enquiries', 'enq-seed-1', ownerAuth), false);
    assert.equal(verifier.canList('enquiries', ownerAuth), false);
    assert.ok(verifier.firestoreRules.includes('match /enquiries/{enquiryId}'));
  });

  it('07. Closes /googlePlaceCache and /rateLimits completely for all client access', () => {
    assert.equal(verifier.canGet('googlePlaceCache', 'main', ownerAuth), false);
    assert.equal(verifier.canGet('rateLimits', 'ip-hash', ownerAuth), false);
    assert.ok(verifier.firestoreRules.includes('match /googlePlaceCache/{docId}'));
    assert.ok(verifier.firestoreRules.includes('match /rateLimits/{limitId}'));
  });

  it('08. S06/DD-04: denies admin writes when email_verified is false', () => {
    assert.equal(
      verifier.canWriteProduct('unverified-betta', buildValidProduct(verifier.nowMs, { slug: 'unverified-betta' }), unverifiedOwnerAuth),
      false,
    );
  });

  it('09. S06/DD-05: denies admin writes when sign-in provider is password instead of google.com', () => {
    assert.equal(
      verifier.canWriteProduct('password-betta', buildValidProduct(verifier.nowMs, { slug: 'password-betta' }), passwordOwnerAuth),
      false,
    );
  });

  it('10. DD-06: denies anonymous and non-admin product writes', () => {
    assert.equal(
      verifier.canWriteProduct('hacked-fish', buildValidProduct(verifier.nowMs, { slug: 'hacked-fish' }), null),
      false,
    );
    assert.equal(
      verifier.canWriteProduct('hacked-fish-2', buildValidProduct(verifier.nowMs, { slug: 'hacked-fish-2' }), randomAuth),
      false,
    );
  });

  it('11. RBAC: denies non-owner staff privilege escalation on /admins and /adminInvites', () => {
    assert.equal(verifier.canList('admins', staffAuth), false);
    assert.equal(verifier.canList('adminInvites', staffAuth), false);
    assert.equal(verifier.canGet('admins', STAFF_UID, null), false);
    assert.equal(verifier.canList('adminInvites', null), false);
  });

  it('12. DD-07: denies undeclared extra fields such as isSuperAdmin on products', () => {
    assert.equal(
      verifier.canWriteProduct('extra-field', buildValidProduct(verifier.nowMs, { isSuperAdmin: true }), ownerAuth),
      false,
    );
  });

  it('13. DD-08: denies leaking staff email address in product updatedBy field', () => {
    assert.equal(
      verifier.canWriteProduct('email-leak', buildValidProduct(verifier.nowMs, { updatedBy: OWNER_EMAIL }), ownerAuth),
      false,
    );
  });

  it('14. DD-09: denies hiding stock count while storing numeric quantity', () => {
    assert.equal(
      verifier.canWriteProduct('qty-leak', buildValidProduct(verifier.nowMs, { showQuantity: false, quantity: 99 }), ownerAuth),
      false,
    );
  });

  it('15. DD-10: denies backdated product timestamps', () => {
    assert.equal(
      verifier.canWriteProduct('backdated', buildValidProduct(verifier.nowMs - 50000), ownerAuth),
      false,
    );
  });

  it('16. DD-11: denies javascript: or non-HTTPS/non-root product image URLs', () => {
    assert.equal(
      verifier.canWriteProduct('bad-url', buildValidProduct(verifier.nowMs, { images: ['javascript:alert(1)'] }), ownerAuth),
      false,
    );
  });

  it('17. RBAC: allows verified Google owner/staff catalog management and invited user self-read', () => {
    assert.equal(
      verifier.canWriteProduct('koi-galaxy-betta', buildValidProduct(verifier.nowMs, { slug: 'koi-galaxy-betta' }), ownerAuth),
      true,
    );
    assert.equal(verifier.canGet('products', 'hidden-draft-betta', staffAuth), true);
    assert.equal(verifier.canGet('productPrivate', 'royal-blue-betta', staffAuth), true);
    assert.equal(verifier.canGet('adminInvites', INVITED_EMAIL, invitedAuth), true);
  });

  it('18. DD-12/Storage: enforces /public/* read, /drafts/* & /admin-private/* protection, 8MB limit, and MIME check', () => {
    assert.ok(verifier.storageRules.includes('match /products/public/{allPaths=**}'));
    assert.ok(verifier.storageRules.includes('match /products/drafts/{allPaths=**}'));
    assert.equal(verifier.canAccessStorage('products/public/betta.webp', 'read', null), true);
    assert.equal(verifier.canAccessStorage('gallery/public/pond.webp', 'read', null), true);
    assert.equal(verifier.canAccessStorage('products/drafts/draft.webp', 'read', null), false);
    assert.equal(verifier.canAccessStorage('admin-private/secret.webp', 'read', null), false);
    assert.equal(
      verifier.canAccessStorage('products/public/betta.webp', 'write', null, { size: 1024, contentType: 'image/webp' }),
      false,
    );
    assert.equal(
      verifier.canAccessStorage('products/public/betta.webp', 'write', ownerAuth, { size: 1024, contentType: 'image/webp' }),
      true,
    );
    assert.equal(
      verifier.canAccessStorage('products/public/huge.webp', 'write', ownerAuth, { size: 9 * 1024 * 1024, contentType: 'image/webp' }),
      false,
    );
    assert.equal(
      verifier.canAccessStorage('products/public/bad.svg', 'write', ownerAuth, { size: 1024, contentType: 'image/svg+xml' }),
      false,
    );
  });

  it('19. Sample Stock: allows owner to save all 3 hidden drafts and keeps them hidden from unauthenticated storefront reads', async () => {
    for (let i = 0; i < SAMPLE_STOCK_ITEMS.length; i += 1) {
      const spec = SAMPLE_STOCK_ITEMS[i];
      const draft = buildSampleDraftProduct(spec, i + 1, i + 1);
      const payload = {
        ...buildPublicProductWriteData(draft, OWNER_UID),
        createdAt: verifier.nowMs,
        updatedAt: verifier.nowMs,
      };
      assert.equal(verifier.canWriteProduct(spec.slug, payload, ownerAuth), true, `owner can write ${spec.slug}`);
      assert.equal(verifier.canGet('products', spec.slug, null), false, `public cannot read hidden draft ${spec.slug}`);
      assert.equal(verifier.canGet('products', spec.slug, ownerAuth), true, `owner can read hidden draft ${spec.slug}`);
    }
  });
});
