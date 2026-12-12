# Midhula Farm Hut — Firestore & Storage Security Specification

## 1. Data Invariants
1. **Admin Authority**: Only verified Google-authenticated admins (`request.auth.token.email.lower() == 'benyaminjoy12@gmail.com' && request.auth.token.email_verified == true`, a verified user whose `request.auth.uid` exists in `/admins/{uid}`, or a verified user whose lowercase email exists in `/adminInvites/{email}`) may create/update/delete products, update `siteSettings`, or write/trim `/activity`.
2. **Owner-Only Team Writes**: Only the bootstrapped main owner may create, update, or delete `/admins/{uid}` and `/adminInvites/{email}` (invited staff may self-claim `/admins/{uid}` and remove their consumed `/adminInvites/{email}` once on first sign-in).
3. **Public Storefront Catalog**: `/products/{productId}` (`get`, `list` where `visible == true`) and `/siteSettings/main` (`get`) are publicly readable without exposing PII or `resource.data` leaks.
4. **URL & Protocol Safety**: `products.images` and `siteSettings` external links reject `javascript:`, `data:`, and non-HTTPS schemes via `isSafeExternalUrl` and `isSafeImagePathOrUrl`.
5. **WhatsApp-Only Enquiries (Zero PII Storage)**: `/enquiries/{enquiryId}` is locked with `allow read, write: if false;`. Cart and wholesale forms open `wa.me` directly in the user's browser and never store customer names, cities, or order notes in Firestore or `localStorage`.
6. **Firebase Storage Uploads (`storage.rules`)**: `/products/public/**` and `/gallery/public/**` are publicly readable; `/products/drafts/**`, `/gallery/drafts/**`, and `/admin-private/**` require a verified admin; writes/deletes require a verified admin (`email_verified == true`, `email is string`) with `0 < size <= 8MB` and `contentType in ['image/jpeg', 'image/png', 'image/webp']`.
7. **App Check**: Client initializes Firebase App Check (`src/firebase.ts`) with reCAPTCHA v3 when `VITE_RECAPTCHA_SITE_KEY` is configured; enable enforcement in Firebase Console after registering the site key.

## 2. Executable Emulator Test Suite (`firestore.rules.test.ts`)
Run against the Firebase Firestore Emulator Suite:
```bash
firebase emulators:exec --only firestore "npm run test:rules"
```

### The "Dirty Dozen" Adversarial Cases Covered (All Assert `PERMISSION_DENIED`)
1. Unauthenticated Product Create
2. Unverified Admin Email Spoof (`email_verified: false`)
3. Shadow Field Injection on Product (`hasOnly`)
4. Value Poisoning & Unsafe URL Scheme (`javascript:` / oversized strings) on Product
5. ID Poisoning on Product
6. Immutable `createdAt` Tampering on Product Update
7. PII Leak on Enquiries Get by Non-Admin
8. PII Scraping on Enquiries List by Non-Admin
9. Enquiry Status / `adminNotes` Spoofing on Create
10. Enquiry Denial-of-Wallet Payload (`itemsSummary > 2000` / forged timestamp)
11. Self-Admin Privilege Escalation & Staff Admin-List Tampering
12. Settings Document Hijack (`/siteSettings/other`, non-admin write, unsafe URL) + `/rateLimits` client denial
