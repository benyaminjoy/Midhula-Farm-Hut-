# Midhula Farm Hut — Media & Image Asset Credits

This file tracks all visual media displayed on the storefront and lists the exact files to replace when supplying fresh original farm and Instagram photography.

## Brand & Official Farm Media
| Asset / Source | Description | Provenance / Credit |
| :--- | :--- | :--- |
| `/public/assets/logo.png`, `logo-96.webp`, `logo-192.webp`, `logo-400.webp` | Midhula Farm Hut round monogram badge | Supplied by Midhula Farm Hut (Owner Rights) |
| `/public/pwa-192x192.png`, `pwa-512x512.png`, `pwa-maskable-512x512.png`, `apple-touch-icon.png` | PWA & iOS home-screen icons | Derived from supplied `/public/assets/logo.png` |
| Official YouTube Channel (`UCUtYMR_G5RFADsxhUkESfoQ`) | Official farm clips (`agBknv-08QI`, `a1dv0iGx_yg`, `3r_X2H8XQ7o`, `oNBIx_zb_yw`, `HSs3koB9ecU`, `e_Zez3qkU50`, `-FiH7AZ6R0s`) & `maxresdefault.jpg` / `hqdefault.jpg` thumbnails | Midhula Farm Hut · Official YouTube |
| Live WebGL Betta & Fallback Still (`/public/assets/betta-still-600.webp`, `betta-still-1200.webp`) | Procedural 3D Royal Sapphire Halfmoon Male Betta rendered in-browser + single-male still fallback | Custom WebGL artwork for Midhula Farm Hut |

## Hero & Our Farm Photos — Owner Replacement List
The responsive WebP sets below currently use interim farm images copied from `/public/assets/images/` so the layout renders cleanly with 400/800/1200 breakpoints. Replace each set with original photos taken at Midhula Farm Hut (Nooluvally, Thrissur):

1. **Hero background behind hero text**:
   - `public/assets/instagram/hero-farm-400.webp`
   - `public/assets/instagram/hero-farm-800.webp`
   - `public/assets/instagram/hero-farm-1200.webp`
2. **Our Farm photo 1 (Betta racks)**:
   - `public/assets/instagram/our-farm-01-400.webp`
   - `public/assets/instagram/our-farm-01-800.webp`
   - `public/assets/instagram/our-farm-01-1200.webp`
3. **Our Farm photo 2 (Breeding tanks)**:
   - `public/assets/instagram/our-farm-02-400.webp`
   - `public/assets/instagram/our-farm-02-800.webp`
   - `public/assets/instagram/our-farm-02-1200.webp`
4. **Our Farm photo 3 (Freshwater shrimp tanks)**:
   - `public/assets/instagram/our-farm-03-400.webp`
   - `public/assets/instagram/our-farm-03-800.webp`
   - `public/assets/instagram/our-farm-03-1200.webp`
5. **Our Farm photo 4 (Live-fish dispatch packing)**:
   - `public/assets/instagram/our-farm-04-400.webp`
   - `public/assets/instagram/our-farm-04-800.webp`
   - `public/assets/instagram/our-farm-04-1200.webp`

## Adding Verified `@midhula_farm_hut` Instagram Posts
`src/components/InstagramSection.tsx` stays hidden when `INSTAGRAM_POSTS` in `src/content/instagram.ts` is empty (and no published `instagramPosts` exist in Firestore). To enable it:
1. Save WebP files (`400`, `800`, `1200`) under `public/assets/instagram/` (e.g. `post-01-400.webp`, `post-01-800.webp`, `post-01-1200.webp`).
2. Add each item to `INSTAGRAM_POSTS` in `src/content/instagram.ts` with its original `https://www.instagram.com/p/...` or `/reel/...` URL, English + Malayalam alt text & captions, and `credit: '@midhula_farm_hut'`.

## Catalog Items Currently Using On-Brand "Photo Coming Soon" Tile (7 of 10)
Supply original product photos (upload via `/admin` or save in `public/assets/instagram/` and reference in `src/data/products.json`):
1. `royal-blue-halfmoon-betta` — Royal Blue Halfmoon Betta
2. `blue-moscow-guppy` — Blue Moscow Guppy
3. `koi-galaxy-betta` — Koi Galaxy Betta
4. `red-cobra-guppy` — Red Cobra Guppy
5. `platy-mix` — Freshwater Platy Varieties
6. `blue-crayfish` — Freshwater Crayfish
7. `aquarium-essentials-pack` — Aquarium Supplies & Food
