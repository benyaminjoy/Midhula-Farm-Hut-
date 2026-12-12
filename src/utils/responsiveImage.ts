export type ImagePreset = 'hero' | 'card' | 'gallery' | 'thumbnail';

export interface ResponsiveImageProps {
  src: string;
  srcSet?: string;
  sizes?: string;
}

const DEFAULT_SIZES: Record<ImagePreset, string> = {
  hero: '(max-width: 768px) 100vw, (max-width: 1280px) 60vw, 1200px',
  card: '(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 400px',
  gallery: '(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 400px',
  thumbnail: '(max-width: 640px) 33vw, 200px',
};

const WIDE_BANNER_BASES = new Set<string>();

const LEGACY_POST_ASSET_BASES: Record<string, string> = {
  '01': 'hero_royal_blue_betta_1795258535903',
  '02': 'gallery_betta_racks_kerala_1795258535624',
  '03': 'farm_dumbo_guppy_1795258535786',
  '04': 'farm_koi_betta_1795258537019',
  '05': 'farm_mixed_shrimp_1795258536773',
  '06': 'gallery_kerala_shade_tanks_1795258541068',
  '07': 'shipping_live_fish_box_1795256251093',
  '08': 'prod_blue_crayfish_1795256313363',
  '09': 'prod_blue_moscow_guppy_1795256712556',
};

function resolveSpecialAsset(trimmed: string, preset: ImagePreset): ResponsiveImageProps | null {
  if (/^\/assets\/logo(?:-(?:96|192|400))?\.(?:png|webp)$/i.test(trimmed)) {
    return {
      src: preset === 'card' || preset === 'gallery' ? '/assets/logo-400.webp' : '/assets/logo-192.webp',
      srcSet: '/assets/logo-96.webp 96w, /assets/logo-192.webp 192w, /assets/logo-400.webp 400w',
      sizes: preset === 'thumbnail' ? '56px' : '96px',
    };
  }
  if (/^\/assets\/betta-still(?:-(?:600|1200))?\.webp$/i.test(trimmed)) {
    return {
      src: '/assets/betta-still-1200.webp',
      srcSet: '/assets/betta-still-600.webp 600w, /assets/betta-still-1200.webp 1200w',
      sizes: '(max-width: 767px) 100vw, 1200px',
    };
  }
  if (/^\/assets\/betta-cutout(?:-320)?\.webp$/i.test(trimmed)) {
    return {
      src: '/assets/betta-cutout.webp',
      srcSet: '/assets/betta-cutout-320.webp 320w, /assets/betta-cutout.webp 600w',
      sizes: '(max-width: 767px) 72vw, (max-width: 1024px) 440px, 500px',
    };
  }
  const igMatch = trimmed.match(/^\/assets\/instagram\/([a-zA-Z0-9_-]+?)(?:-(?:400|800|1200))?\.webp$/i);
  if (igMatch) {
    const base = igMatch[1];
    const w400 = `/assets/instagram/${base}-400.webp`;
    const w800 = `/assets/instagram/${base}-800.webp`;
    const w1200 = `/assets/instagram/${base}-1200.webp`;
    const src = preset === 'thumbnail' ? w400 : preset === 'hero' ? w1200 : w800;
    return {
      src,
      srcSet: `${w400} 400w, ${w800} 800w, ${w1200} 1200w`,
      sizes: DEFAULT_SIZES[preset],
    };
  }
  return null;
}

export function getYouTubeThumbnailFallback(url: string): string | null {
  if (/^https:\/\/i\.ytimg\.com\/vi\/[a-zA-Z0-9_-]+\/maxresdefault\.jpg$/i.test(url)) {
    return url.replace(/\/maxresdefault\.jpg$/i, '/hqdefault.jpg');
  }
  return null;
}

function buildLocalImageProps(base: string, preset: ImagePreset): ResponsiveImageProps {
  const w400 = `/assets/images/${base}-400.webp`;
  const w800 = `/assets/images/${base}-800.webp`;
  const has1200 = WIDE_BANNER_BASES.has(base);
  const w1200 = `/assets/images/${base}-1200.webp`;
  const srcSet = has1200 ? `${w400} 400w, ${w800} 800w, ${w1200} 1200w` : `${w400} 400w, ${w800} 800w`;
  const useWide = has1200 && (preset === 'hero' || preset === 'gallery');
  const src = preset === 'thumbnail' ? w400 : useWide ? w1200 : w800;
  return { src, srcSet, sizes: DEFAULT_SIZES[preset] };
}

/**
 * Resolves local farm asset paths (including legacy `.jpg`/`.png` references)
 * to WebP responsive `src`, `srcSet`, and `sizes` attributes.
 * External URLs (e.g. Firebase Storage download URLs) are returned unchanged.
 */
export function resolveResponsiveImage(
  rawUrl: string | undefined | null,
  preset: ImagePreset = 'card'
): ResponsiveImageProps {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return { src: '' };

  const special = resolveSpecialAsset(trimmed, preset);
  if (special) return special;

  const legacyPostMatch = trimmed.match(/\/posts\/post-(0[1-9])(?:-(?:400|800))?\.webp$/i);
  const legacyBase = legacyPostMatch ? LEGACY_POST_ASSET_BASES[legacyPostMatch[1]] : null;
  const normalizedUrl = legacyBase ? `/assets/images/${legacyBase}-800.webp` : trimmed;

  const localMatch = normalizedUrl.match(
    /^\/(?:src\/)?assets\/images\/([a-zA-Z0-9_-]+?)(?:-(?:400|800|1200|1600))?\.(?:jpg|jpeg|png|webp)$/i
  );
  return localMatch ? buildLocalImageProps(localMatch[1], preset) : { src: trimmed };
}
