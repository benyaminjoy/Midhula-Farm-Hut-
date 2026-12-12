/**
 * Single shared allowlist of remote HTTPS image hosts permitted across:
 * 1. Catalog URL sanitization (`src/utils/catalogData.ts`)
 * 2. Production CSP `img-src` header (`vercel.json`, verified in `scripts/verify-release.mjs`)
 */
export const ALLOWED_IMAGE_HOSTS = [
  'firebasestorage.googleapis.com',
  'storage.googleapis.com',
  'i.ytimg.com',
  'lh3.googleusercontent.com',
  'places.googleapis.com',
] as const;

const ALLOWED_IMAGE_HOST_SET = new Set<string>(ALLOWED_IMAGE_HOSTS);

export function isAllowedImageHost(hostname: string): boolean {
  return ALLOWED_IMAGE_HOST_SET.has(hostname.toLowerCase());
}
